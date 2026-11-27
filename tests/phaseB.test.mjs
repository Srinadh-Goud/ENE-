import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createAppServer } from '../server/index.mjs';
import { classifyProviderError } from '../server/provider/errorClassifier.mjs';
import { LiveSessionBridge } from '../server/provider/liveSessionBridge.mjs';
import {
  base64ToBytes,
  bytesToBase64,
  float32ToPcm16Bytes,
  pcm16BytesToFloat32,
  resampleFloat32,
} from '../src/audio/pcmCodec.ts';
import { ConversationController } from '../src/voice/conversationController.ts';
import { appendTranscriptDelta, finalizeTurnTranscripts } from '../src/voice/transcriptReducer.ts';

class MockBridgeWebSocket {
  constructor() {
    this.readyState = 1;
    this.sent = [];
    this.closedWith = null;
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close(code, reason) {
    this.readyState = 3;
    this.closedWith = { code, reason };
  }
}

class MockClientWebSocket {
  constructor() {
    this.readyState = 0;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    this.sent = [];
    this.closed = false;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(payload) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
}

test('classifyProviderError maps key, quota, model, and network errors without leaking secrets', () => {
  assert.equal(classifyProviderError(new Error('GEMINI_API_KEY is missing.')).code, 'MISSING_API_KEY');
  const invalid = classifyProviderError(new Error('403 API_KEY_INVALID AIzaSyFakeKey999999'));
  assert.equal(invalid.code, 'INVALID_API_KEY');
  assert.equal(invalid.message.includes('AIzaSyFakeKey999999'), false);
  assert.equal(classifyProviderError(new Error('429 RESOURCE_EXHAUSTED')).code, 'QUOTA_EXHAUSTED');
  assert.equal(classifyProviderError(new Error('getaddrinfo ENOTFOUND')).code, 'NETWORK_ERROR');
});

test('LiveSessionBridge waits for setupComplete, requests greeting once, ignores thought text, and forwards audio', async () => {
  const ws = new MockBridgeWebSocket();
  const clientContentCalls = [];
  const realtimeCalls = [];
  let capturedCallbacks = null;
  let sessionClosed = false;

  const bridge = new LiveSessionBridge({
    ws,
    apiKey: 'test-key',
    resolveModel: async () => 'gemini-2.5-flash-native-audio-latest',
    connectLive: async ({ callbacks }) => {
      capturedCallbacks = callbacks;
      return {
        sendClientContent: (p) => clientContentCalls.push(p),
        sendRealtimeInput: (p) => realtimeCalls.push(p),
        close: () => {
          sessionClosed = true;
        },
      };
    },
  });

  await bridge.start();
  // Duplicate start call must be ignored
  await bridge.start();

  // Audio sent before setupComplete must not be forwarded
  bridge.handleClientMessage(JSON.stringify({ type: 'audio', data: 'AAAA' }));
  assert.equal(realtimeCalls.length, 0);

  capturedCallbacks.onopen();
  capturedCallbacks.onmessage({ setupComplete: { sessionId: 's1' } });

  assert.equal(clientContentCalls.length, 1);
  assert.equal(ws.sent.some((m) => m.type === 'provider_ready'), true);
  assert.equal(ws.sent.filter((m) => m.type === 'greeting_requested').length, 1);

  // Send model turn containing a thought part + audio part + outputTranscription
  capturedCallbacks.onmessage({
    serverContent: {
      modelTurn: {
        parts: [
          { thought: true, text: 'Internal reasoning must not reach transcript' },
          { inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AQID' } },
        ],
      },
      outputTranscription: { text: 'Hello there!' },
    },
  });

  const transcripts = ws.sent.filter((m) => m.type === 'transcript');
  assert.equal(transcripts.length, 1);
  assert.equal(transcripts[0].delta, 'Hello there!');
  assert.equal(
    ws.sent.some((m) => JSON.stringify(m).includes('Internal reasoning')),
    false
  );

  // Real audio after setupComplete is forwarded via sendRealtimeInput({ audio })
  bridge.handleClientMessage(JSON.stringify({ type: 'audio', data: 'BBBB', mimeType: 'audio/pcm;rate=16000' }));
  assert.equal(realtimeCalls.length, 1);
  assert.deepEqual(realtimeCalls[0], { audio: { data: 'BBBB', mimeType: 'audio/pcm;rate=16000' } });

  // Interruption event advances turnId
  capturedCallbacks.onmessage({ serverContent: { interrupted: true } });
  assert.equal(ws.sent.some((m) => m.type === 'interrupted' && m.turnId === 1), true);

  bridge.handleClientMessage(JSON.stringify({ type: 'stop' }));
  assert.equal(sessionClosed, true);
  assert.equal(ws.readyState, 3);
});

test('pcmCodec encodes, decodes, resamples, and base64-converts accurately', () => {
  const original = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const bytes = float32ToPcm16Bytes(original);
  assert.equal(bytes.byteLength, 10);
  // 0.5 -> ~16384 in little-endian
  const view = new DataView(bytes.buffer);
  assert.equal(view.getInt16(2, true), 16384);

  const decoded = pcm16BytesToFloat32(bytes);
  assert.ok(Math.abs(decoded[1] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[2] + 0.5) < 0.001);

  const b64 = bytesToBase64(bytes);
  assert.deepEqual(base64ToBytes(b64), bytes);

  const input48k = new Float32Array(480);
  for (let i = 0; i < input48k.length; i++) {
    input48k[i] = Math.sin((2 * Math.PI * i) / 48);
  }
  const out16k = resampleFloat32(input48k, 48000, 16000);
  assert.equal(out16k.length, 160);
});

test('transcriptReducer concatenates deltas cleanly and preserves repeated phrases', () => {
  let list = [];
  list = appendTranscriptDelta(list, { role: 'user', delta: 'yes', finished: false, turnId: 2, timestamp: 1 });
  list = appendTranscriptDelta(list, { role: 'user', delta: ' yes', finished: true, turnId: 2, timestamp: 2 });
  assert.equal(list.length, 1);
  assert.equal(list[0].text, 'yes yes');
  assert.equal(list[0].finalized, true);

  list = appendTranscriptDelta(list, { role: 'tutor', delta: 'Hi', finished: false, turnId: 3, timestamp: 3 });
  list = finalizeTurnTranscripts(list, 3, { interrupted: true });
  assert.equal(list[1].finalized, true);
  assert.equal(list[1].interrupted, true);
});

test('ConversationController manages full lifecycle, single greeting, interruption, mute, cleanup, and second call', async () => {
  const createdWs = [];
  let micControls = [];
  let playerControls = [];
  let ctxClosed = 0;

  const controller = new ConversationController({
    getWsUrl: () => 'ws://localhost/ws/live',
    createAudioContext: () => ({
      state: 'running',
      resume: async () => {},
      close: async () => {
        ctxClosed += 1;
      },
    }),
    createMicCapture: (_ctx, callbacks) => {
      const ctrl = {
        muted: false,
        transmitting: false,
        stopped: false,
        callbacks,
        start: async () => {},
        setMuted: (m) => {
          ctrl.muted = m;
        },
        setTransmitting: (t) => {
          ctrl.transmitting = t;
        },
        isMuted: () => ctrl.muted,
        stop: () => {
          ctrl.stopped = true;
        },
      };
      micControls.push(ctrl);
      return ctrl;
    },
    createAudioPlayer: (_ctx, callbacks) => {
      const player = {
        enqueued: [],
        interruptedCount: 0,
        disposed: false,
        activeNodes: 0,
        callbacks,
        enqueue: (data) => {
          player.enqueued.push(data);
          player.activeNodes = 1;
        },
        interrupt: () => {
          player.interruptedCount += 1;
          player.activeNodes = 0;
        },
        getStatus: () => ({
          status: player.activeNodes > 0 ? 'playing' : 'idle',
          activeNodes: player.activeNodes,
          generation: player.interruptedCount,
        }),
        dispose: () => {
          player.disposed = true;
          player.activeNodes = 0;
        },
      };
      playerControls.push(player);
      return player;
    },
    createWebSocket: () => {
      const ws = new MockClientWebSocket();
      createdWs.push(ws);
      return ws;
    },
    interruptedPulseMs: 20,
  });

  const states = [];
  controller.subscribe((s) => {
    if (states[states.length - 1] !== s.state) states.push(s.state);
  });

  await controller.startCall();
  // Second startCall while connecting must be ignored
  await controller.startCall();
  assert.equal(createdWs.length, 1);

  const ws1 = createdWs[0];
  ws1.open();
  assert.deepEqual(ws1.sent[0], { type: 'start' });

  ws1.receive({ type: 'provider_ready', model: 'gemini-2.5-flash-native-audio-latest', setupLatencyMs: 200 });
  ws1.receive({ type: 'greeting_requested', timestamp: Date.now() });
  ws1.receive({ type: 'audio', data: 'AQID', sampleRate: 24000, turnId: 1 });
  ws1.receive({ type: 'transcript', role: 'tutor', delta: 'Welcome!', finished: true, turnId: 1 });
  ws1.receive({ type: 'turn_complete', turnId: 1, generationComplete: true, waitingForInput: true });

  // Simulate playback draining
  playerControls[0].activeNodes = 0;
  playerControls[0].callbacks.onDrain();
  assert.equal(controller.getSnapshot().state, 'LISTENING');

  // Mute prevents sending audio chunks
  controller.toggleMute();
  micControls[0].callbacks.onChunk('AAAA', 0.1);
  assert.equal(ws1.sent.filter((m) => m.type === 'audio').length, 0);

  // Unmute resumes sending audio chunks
  controller.toggleMute();
  micControls[0].callbacks.onChunk('BBBB', 0.2);
  assert.equal(ws1.sent.filter((m) => m.type === 'audio').length, 1);

  // User speaks -> THINKING -> SPEAKING -> INTERRUPTED
  ws1.receive({ type: 'transcript', role: 'user', delta: 'How are you?', finished: true, turnId: 2 });
  assert.equal(controller.getSnapshot().state, 'THINKING');
  ws1.receive({ type: 'audio', data: 'BAUG', sampleRate: 24000, turnId: 2 });
  assert.equal(controller.getSnapshot().state, 'SPEAKING');
  ws1.receive({ type: 'interrupted', turnId: 2 });
  assert.equal(playerControls[0].interruptedCount, 1);
  assert.equal(controller.getSnapshot().state, 'INTERRUPTED');

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(controller.getSnapshot().state, 'LISTENING');

  // Safe diagnostic report excludes raw audio and secrets
  const report = controller.buildDiagnosticReport();
  assert.equal(report.includes('BBBB'), false);

  controller.endCall();
  assert.equal(controller.getSnapshot().state, 'ENDED');
  assert.equal(micControls[0].stopped, true);
  assert.equal(playerControls[0].disposed, true);
  assert.equal(ctxClosed, 1);

  // Stale WS message after endCall must be ignored
  ws1.receive({ type: 'audio', data: 'ZZZZ', sampleRate: 24000, turnId: 99 });
  assert.equal(controller.getSnapshot().state, 'ENDED');

  // Second call works cleanly
  await controller.startCall();
  assert.equal(createdWs.length, 2);
  assert.equal(controller.getSnapshot().state, 'CONNECTING');
  controller.dispose();
});

test('ConversationController enforces bounded connection and thinking timeouts', async () => {
  let ws;
  const controller = new ConversationController({
    getWsUrl: () => 'ws://localhost/ws/live',
    connectTimeoutMs: 40,
    responseTimeoutMs: 40,
    createAudioContext: () => ({
      state: 'running',
      resume: async () => {},
      close: async () => {},
    }),
    createMicCapture: () => ({
      start: async () => {},
      setMuted: () => {},
      setTransmitting: () => {},
      isMuted: () => false,
      stop: () => {},
    }),
    createAudioPlayer: () => ({
      enqueue: () => {},
      interrupt: () => {},
      getStatus: () => ({ status: 'idle', activeNodes: 0, generation: 0 }),
      dispose: () => {},
    }),
    createWebSocket: () => {
      ws = new MockClientWebSocket();
      return ws;
    },
  });

  await controller.startCall();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(controller.getSnapshot().state, 'ERROR');
  assert.match(controller.getSnapshot().diagnostics.lastSanitizedError, /Timed out connecting/);

  // Now verify THINKING timeout
  await controller.startCall();
  ws.open();
  ws.receive({ type: 'provider_ready', model: 'gemini-2.5-flash-native-audio-latest', setupLatencyMs: 50 });
  ws.receive({ type: 'greeting_requested', timestamp: Date.now() });
  ws.receive({ type: 'audio', data: 'AQID', sampleRate: 24000, turnId: 1 });
  ws.receive({ type: 'turn_complete', turnId: 1, generationComplete: true, waitingForInput: true });
  ws.receive({ type: 'transcript', role: 'user', delta: 'Hello', finished: true, turnId: 2 });
  assert.equal(controller.getSnapshot().state, 'THINKING');
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(controller.getSnapshot().state, 'ERROR');
  assert.match(controller.getSnapshot().diagnostics.lastSanitizedError, /timed out/);
  controller.dispose();
});

test('Backend HTTP health and WebSocket upgrade endpoints work cleanly on ephemeral port', async () => {
  const srv = await createAppServer({ port: 0 });
  try {
    const res = await fetch(`http://127.0.0.1:${srv.port}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(typeof body.sdkVersion, 'string');

    await new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws/live`);
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'stop' }));
      });
      ws.on('close', () => resolve());
      ws.on('error', reject);
    });
  } finally {
    await srv.closeAll();
  }
});
