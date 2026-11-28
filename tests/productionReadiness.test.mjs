import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { AuthError, createSupabaseAuthHelper } from '../server/auth/supabaseServer.mjs';
import { createAppServer } from '../server/index.mjs';
import { sanitizeErrorMessage } from '../server/provider/liveProbe.mjs';
import { LiveSessionBridge, resolveVerifiedLiveModel } from '../server/provider/liveSessionBridge.mjs';
import { ConversationController } from '../src/voice/conversationController.ts';
import { appendTranscriptDelta } from '../src/voice/transcriptReducer.ts';

function makeStubAuth() {
  return {
    env: {
      authConfigured: true,
      adminConfigured: false,
      googleOAuthConfigured: false,
      guestMaxSessionsPerHour: 5,
      guestMaxSessionSeconds: 600,
    },
    async verifyToken(token) {
      if (!token) throw new AuthError(401, 'AUTH_REQUIRED', 'Unauthorized');
      return { user: { id: 'u-1', email: 'test@example.com' }, userClient: {} };
    },
  };
}

test('sanitizeErrorMessage redacts Gemini keys, Supabase secret/publishable keys, Bearer tokens, and JWTs', () => {
  const sample =
    'Failed calling AIzaSyDummySecretValue123456 with sb_secret_AbCdEf1234567890 sb_publishable_ZzYyXx987654321 Authorization: Bearer mySecretTok eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature';
  const sanitized = sanitizeErrorMessage(new Error(sample));
  assert.doesNotMatch(sanitized, /AIzaSyDummySecretValue/);
  assert.doesNotMatch(sanitized, /sb_secret_AbCdEf/);
  assert.doesNotMatch(sanitized, /sb_publishable_ZzYyXx/);
  assert.doesNotMatch(sanitized, /eyJhbGciOiJIUzI1NiJ9/);
  assert.doesNotMatch(sanitized, /mySecretTok/);
  assert.match(sanitized, /\[REDACTED_API_KEY\]/);
  assert.match(sanitized, /\[REDACTED_SUPABASE_KEY\]/);
  assert.match(sanitized, /\[REDACTED_JWT\]/);
});

test('Production CORS and WebSocket Origin checks enforce ALLOWED_ORIGINS safely', async () => {
  const prevAllowed = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://app.ene2.example';
  const srv = await createAppServer({ port: 0, authHelper: makeStubAuth() });

  try {
    // Disallowed Origin on /api/health returns 403
    const blockedHttp = await fetch(`http://127.0.0.1:${srv.port}/api/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(blockedHttp.status, 403);

    // Allowed Origin on OPTIONS preflight + GET /api/health returns CORS headers
    const preflight = await fetch(`http://127.0.0.1:${srv.port}/api/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://app.ene2.example' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://app.ene2.example');

    const allowedHttp = await fetch(`http://127.0.0.1:${srv.port}/api/health`, {
      headers: { Origin: 'https://app.ene2.example' },
    });
    assert.equal(allowedHttp.status, 200);
    assert.equal(allowedHttp.headers.get('access-control-allow-origin'), 'https://app.ene2.example');

    // Disallowed Origin on WebSocket /ws/live upgrade rejects with HTTP 403
    const wsStatus = await new Promise((resolve) => {
      const req = http.request({
        host: '127.0.0.1',
        port: srv.port,
        path: '/ws/live',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
          'Sec-WebSocket-Version': '13',
          Origin: 'https://evil.example',
        },
      });
      req.on('response', (res) => resolve(res.statusCode));
      req.on('upgrade', (_res, sock) => {
        sock.destroy();
        resolve(101);
      });
      req.on('error', () => resolve(0));
      req.end();
    });
    assert.equal(wsStatus, 403);

    // Allowed Origin opens WebSocket /ws/live cleanly
    const allowedWsOpened = await new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws/live`, {
        headers: { Origin: 'https://app.ene2.example' },
      });
      ws.once('open', () => {
        ws.close();
        resolve(true);
      });
      ws.once('error', () => resolve(false));
    });
    assert.equal(allowedWsOpened, true);
  } finally {
    if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevAllowed;
    await srv.closeAll();
  }
});

test('saveLearningState uses existing UUID update + insert without partial-index onConflict and savePracticeState isolates bridge deletes', async () => {
  const deletedTables = [];
  const updatedIds = [];
  const insertedRows = [];

  const mockClient = {
    from(table) {
      return {
        upsert: async (_rows, opts) => {
          assert.notEqual(opts?.onConflict, 'user_id,meaning_key');
          assert.notEqual(opts?.onConflict, 'user_id,concept_key');
          return { error: null };
        },
        select: () => ({
          eq: async () => {
            if (table === 'vocabulary_records') {
              return { data: [{ id: 'uuid-v1', meaning_key: 'concise::clear' }], error: null };
            }
            return { data: [], error: null };
          },
        }),
        update: () => ({
          eq: () => ({
            eq: async (_col, id) => {
              updatedIds.push(id);
              return { error: null };
            },
          }),
        }),
        insert: async (rows) => {
          insertedRows.push({ table, count: rows.length });
          return { error: null };
        },
        delete: () => ({
          eq: () => {
            deletedTables.push(table);
            return {
              error: null,
              in: async () => ({ error: null }),
            };
          },
        }),
      };
    },
  };

  const helper = createSupabaseAuthHelper({
    env: { url: 'https://x.supabase.co', anonKey: 'a', serviceRoleKey: '', authConfigured: true, adminConfigured: false, googleOAuthConfigured: false },
    createClient: () => ({}),
  });

  const learnRes = await helper.saveLearningState(mockClient, 'u-1', {
    educationalMemoryConsent: true,
    state: {
      vocabulary: [
        { wordOrExpression: 'concise', meaningKey: 'concise::clear', simpleMeaning: 'brief and clear' },
        { wordOrExpression: 'articulate', meaningKey: 'articulate::express clearly', simpleMeaning: 'express thoughts clearly' },
      ],
      mistakes: [],
      exerciseAttempts: [],
    },
  });
  assert.equal(learnRes.cloudSynced, true);
  assert.deepEqual(updatedIds, ['uuid-v1']);
  assert.equal(insertedRows.some((r) => r.table === 'vocabulary_records' && r.count === 1), true);

  deletedTables.length = 0;
  const pracRes = await helper.savePracticeState(mockClient, 'u-1', {
    educationalMemoryConsent: true,
    state: { bridgeHistory: [], pronunciationHistory: [], recognitionMismatches: [] },
  });
  assert.equal(pracRes.cloudSynced, true);
  assert.deepEqual(deletedTables, ['bridge_practice_records', 'pronunciation_practice_attempts']);
});

test('Low-latency optimization: VAD config, 0ms configured model resolution, WS backpressure drop guard, and cumulative transcript reconciliation', async () => {
  // 1. Explicit configuredModel resolves synchronously without WAN discovery
  const resolved = await resolveVerifiedLiveModel({
    apiKey: 'dummy',
    configuredModel: 'models/gemini-2.5-flash-native-audio-latest',
  });
  assert.equal(resolved, 'gemini-2.5-flash-native-audio-latest');

  // 2. LiveSessionBridge sends realtimeInputConfig.automaticActivityDetection & audioStreamEnd
  let capturedConfig = null;
  const sentRealtime = [];
  const wsStub = { readyState: 1, send: () => {}, close: () => {} };
  const bridge = new LiveSessionBridge({
    ws: wsStub,
    apiKey: 'dummy',
    configuredModel: 'gemini-2.5-flash-native-audio-latest',
    connectLive: async ({ config, callbacks }) => {
      capturedConfig = config;
      setTimeout(() => callbacks.onmessage({ setupComplete: {} }), 5);
      return {
        sendClientContent: () => {},
        sendRealtimeInput: (p) => sentRealtime.push(p),
        close: () => {},
      };
    },
  });
  bridge.handleClientMessage(JSON.stringify({ type: 'start', mode: 'guest' }));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(
    capturedConfig?.realtimeInputConfig?.automaticActivityDetection?.silenceDurationMs,
    500
  );
  assert.equal(
    capturedConfig?.realtimeInputConfig?.automaticActivityDetection?.endOfSpeechSensitivity,
    'END_SENSITIVITY_HIGH'
  );
  bridge.handleClientMessage(JSON.stringify({ type: 'audio_end' }));
  assert.equal(sentRealtime.some((p) => p.audioStreamEnd === true), true);
  bridge.close('test_done');

  // 3. transcriptReducer reconciles multi-word cumulative update while preserving short intentional repeat
  let tList = [];
  tList = appendTranscriptDelta(tList, { role: 'user', delta: 'Hello tutor', finished: false, turnId: 2, timestamp: 1 });
  tList = appendTranscriptDelta(tList, { role: 'user', delta: 'Hello tutor how are you', finished: true, turnId: 2, timestamp: 2 });
  assert.equal(tList[0].text, 'Hello tutor how are you');

  // 4. ConversationController drops excess queued audio on WS backpressure and finalizes user turn on tutor audio
  let fakeWs = null;
  let micCb = null;
  const ctrl = new ConversationController({
    analyticsUseWorker: false,
    createAudioContext: () => ({ state: 'running', resume: async () => {}, close: async () => {} }),
    createAudioPlayer: () => ({ enqueue: () => {}, interrupt: () => {}, getStatus: () => ({ status: 'idle', activeNodes: 0, generation: 1 }), dispose: () => {} }),
    createMicCapture: (_ctx, cb) => {
      micCb = cb;
      return { start: async () => {}, setMuted: () => {}, setTransmitting: () => {}, isMuted: () => false, stop: () => {} };
    },
    createWebSocket: () => {
      fakeWs = {
        readyState: 1,
        bufferedAmount: 128 * 1024, // Simulate congested socket > 64KB
        sent: [],
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        send(d) {
          this.sent.push(JSON.parse(d));
        },
        close() {
          this.readyState = 3;
        },
      };
      setTimeout(() => {
        fakeWs.onopen?.();
        fakeWs.onmessage?.({ data: JSON.stringify({ type: 'provider_ready', model: 'm', setupLatencyMs: 5 }) });
      }, 5);
      return fakeWs;
    },
  });

  await ctrl.startCall(undefined, { mode: 'guest' });
  await new Promise((r) => setTimeout(r, 25));
  const audioCountBefore = fakeWs.sent.filter((m) => m.type === 'audio').length;
  micCb?.onChunk('AAAA', 0.1);
  assert.equal(fakeWs.sent.filter((m) => m.type === 'audio').length, audioCountBefore);
  assert.equal(ctrl.getSnapshot().diagnostics.droppedInputChunks, 1);

  // Incoming tutor audio marks active user transcript finalized cleanly
  fakeWs.onmessage?.({ data: JSON.stringify({ type: 'transcript', role: 'user', delta: 'Hi Maya', finished: false, turnId: 2 }) });
  fakeWs.onmessage?.({ data: JSON.stringify({ type: 'audio', data: 'AAAA', sampleRate: 24000, turnId: 2 }) });
  assert.equal(ctrl.getSnapshot().transcripts[0].finalized, true);
  ctrl.dispose();
});
