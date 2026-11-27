import assert from 'node:assert/strict';
import test from 'node:test';
import { LiveSessionBridge } from '../server/provider/liveSessionBridge.mjs';
import {
  appendGenuineObservation,
  buildGenuineSessionObservation,
  createInitialMemoryState,
  exportStudyDataJson,
  recordCompletedSession,
} from '../src/storage/learnerMemory.ts';
import { ConversationController } from '../src/voice/conversationController.ts';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, v);
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

class MockBridgeWebSocket {
  constructor() {
    this.readyState = 1;
    this.sent = [];
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
  }
}

test('Guest and authenticated transcriptConsent=false prevents storing transcripts and utterance quotes', () => {
  const storage = new MemoryStorage();
  let state = createInitialMemoryState();
  state.profile.learnerName = 'PrivateUser';
  state.transcriptConsent = false;

  const transcripts = [
    { id: '1', turnId: 1, role: 'tutor', text: 'Hello!', finalized: true, timestamp: 1000 },
    { id: '2', turnId: 2, role: 'user', text: 'My secret personal note', finalized: true, timestamp: 2000 },
  ];

  const obs = buildGenuineSessionObservation(transcripts, state.profile, state.transcriptConsent);
  assert.equal(obs, null);

  state = recordCompletedSession(
    state,
    {
      startedAtMs: 1000,
      endedAtMs: 25000,
      profile: state.profile,
      transcripts,
      status: 'completed',
    },
    storage
  );
  state = appendGenuineObservation(state, 'Should be blocked', storage);

  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].durationSeconds, 24);
  assert.equal(state.sessions[0].transcripts.length, 0);
  assert.equal(state.observations.length, 0);
});

test('exportStudyDataJson exports pseudonymous participantId and excludes PII and raw transcripts', () => {
  const storage = new MemoryStorage();
  let state = createInitialMemoryState();
  state.profile.learnerName = 'Srinadh Personal';
  state.studyConsent = true;
  state = recordCompletedSession(
    state,
    {
      startedAtMs: 5000,
      endedAtMs: 65000,
      profile: state.profile,
      transcripts: [
        { id: '1', turnId: 1, role: 'user', text: 'Confidential spoken sentence', finalized: true, timestamp: 6000 },
      ],
      status: 'completed',
    },
    storage
  );

  const rawJson = exportStudyDataJson(state);
  const parsed = JSON.parse(rawJson);

  assert.match(parsed.participantId, /^P-[A-Z0-9]+$/);
  assert.equal(parsed.studyConsent, true);
  assert.equal(parsed.sessions[0].durationSeconds, 60);
  assert.equal(parsed.sessions[0].recordedTurnCount, 1);
  assert.equal(rawJson.includes('Srinadh Personal'), false);
  assert.equal(rawJson.includes('Confidential spoken sentence'), false);
});

test('ConversationController starts in Text Mode without mic permission and enables mic lazily on switch', async () => {
  let micCreated = 0;
  let micStarted = 0;
  let mockWs;

  const controller = new ConversationController({
    getWsUrl: () => 'ws://localhost/ws/live',
    createAudioContext: () => ({ state: 'running', resume: async () => {}, close: async () => {} }),
    createMicCapture: () => {
      micCreated += 1;
      return {
        start: async () => {
          micStarted += 1;
        },
        setMuted: () => {},
        setTransmitting: () => {},
        isMuted: () => false,
        stop: () => {},
      };
    },
    createAudioPlayer: () => ({
      enqueue: () => {},
      interrupt: () => {},
      getStatus: () => ({ status: 'idle', activeNodes: 0, generation: 0 }),
      dispose: () => {},
    }),
    createWebSocket: () => {
      mockWs = {
        readyState: 1,
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        sent: [],
        send(raw) {
          this.sent.push(JSON.parse(raw));
        },
        close() {},
      };
      return mockWs;
    },
  });

  await controller.startCall(undefined, { mode: 'guest' }, { requireMic: false });
  assert.equal(micCreated, 0);
  assert.equal(micStarted, 0);

  mockWs.onopen();
  mockWs.onmessage({
    data: JSON.stringify({
      type: 'provider_ready',
      model: 'gemini-2.5-flash-native-audio-latest',
      setupLatencyMs: 50,
    }),
  });

  assert.equal(controller.sendTextMessage('Hello via text mode'), true);
  assert.equal(mockWs.sent.some((m) => m.type === 'text' && m.text === 'Hello via text mode'), true);

  // Lazy mic activation mid-session uses existing session without recreating WS
  const micOk = await controller.enableMicrophone();
  assert.equal(micOk, true);
  assert.equal(micCreated, 1);
  assert.equal(micStarted, 1);

  controller.dispose();
});

test('LiveSessionBridge configures compression and resumes boundedly without duplicate greeting', async () => {
  const ws = new MockBridgeWebSocket();
  const connectConfigs = [];
  const callbacksList = [];
  const clientContents = [];

  const bridge = new LiveSessionBridge({
    ws,
    apiKey: 'test-key',
    resolveModel: async () => 'gemini-2.5-flash-native-audio-latest',
    connectLive: async ({ config, callbacks }) => {
      connectConfigs.push(config);
      callbacksList.push(callbacks);
      return {
        sendClientContent: (p) => clientContents.push(p),
        sendRealtimeInput: () => {},
        close: () => {},
      };
    },
  });

  bridge.handleClientMessage(JSON.stringify({ type: 'start' }));
  await new Promise((r) => setTimeout(r, 15));

  assert.deepEqual(connectConfigs[0].contextWindowCompression, { slidingWindow: {} });
  assert.deepEqual(connectConfigs[0].sessionResumption, {});

  callbacksList[0].onmessage({ setupComplete: { sessionId: 's1' } });
  assert.equal(clientContents.length, 1);

  // Provider delivers a resumable handle then disconnects unexpectedly
  callbacksList[0].onmessage({ sessionResumptionUpdate: { resumable: true, newHandle: 'res-handle-1' } });
  callbacksList[0].onclose({ code: 1006, reason: 'network blip' });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(connectConfigs.length, 2);
  assert.deepEqual(connectConfigs[1].sessionResumption, { handle: 'res-handle-1' });
  assert.equal(ws.sent.some((m) => m.type === 'reconnecting' && m.attempt === 1), true);

  // Resumed setupComplete must NOT send a duplicate greeting
  callbacksList[1].onmessage({ setupComplete: { sessionId: 's2' } });
  assert.equal(clientContents.length, 1);
  assert.equal(ws.sent.some((m) => m.type === 'provider_ready' && m.resumed === true), true);

  // Exhausting bounded reconnect attempts stops cleanly instead of looping infinitely
  callbacksList[1].onclose({ code: 1006, reason: 'blip 2' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(connectConfigs.length, 3);
  callbacksList[2].onclose({ code: 1006, reason: 'blip 3' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(connectConfigs.length, 3);
  assert.equal(ws.sent.some((m) => m.type === 'error' && m.code === 'PROVIDER_CLOSED'), true);
});
