import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TUTOR_PROFILES,
  buildGreetingPrompt,
  buildTutorSystemInstruction,
  getTutorProfile,
  sanitizeLearnerProfile,
} from '../shared/personalization.mjs';
import { LiveSessionBridge } from '../server/provider/liveSessionBridge.mjs';
import {
  appendGenuineObservation,
  buildGenuineSessionObservation,
  clearLearnerObservations,
  loadLearnerMemory,
  resetLearnerMemory,
  updateLearnerProfile,
} from '../src/storage/learnerMemory.ts';
import { ConversationController } from '../src/voice/conversationController.ts';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, value);
  }
  removeItem(key) {
    this.map.delete(key);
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

test('sanitizeLearnerProfile validates enums and falls back safely on invalid values', () => {
  const clean = sanitizeLearnerProfile({
    learnerName: '  Ravi\nKumar ',
    nativeLanguage: 'Klingon',
    englishLevel: 'Expert99',
    correctionMode: 'unknown',
    tutorId: 'unknown_tutor',
    learningGoal: '  Practice interviews\t\n ',
  });

  assert.equal(clean.learnerName, 'Ravi Kumar');
  assert.equal(clean.nativeLanguage, 'Telugu');
  assert.equal(clean.englishLevel, 'Intermediate');
  assert.equal(clean.correctionMode, 'balanced');
  assert.equal(clean.tutorId, 'maya');
  assert.equal(clean.learningGoal, 'Practice interviews');
});

test('TUTOR_PROFILES define 4 tutors with documented Gemini Live voices', () => {
  assert.equal(TUTOR_PROFILES.length, 4);
  assert.equal(getTutorProfile('maya').voiceName, 'Aoede');
  assert.equal(getTutorProfile('anand').voiceName, 'Puck');
  assert.equal(getTutorProfile('alex').voiceName, 'Charon');
  assert.equal(getTutorProfile('sofia').voiceName, 'Zephyr');
});

test('buildTutorSystemInstruction and buildGreetingPrompt reflect personalization without language leakage', () => {
  const instruction = buildTutorSystemInstruction(
    {
      learnerName: 'Priya',
      nativeLanguage: 'Tamil',
      englishLevel: 'Beginner',
      learningGoal: 'College presentations',
      interests: 'Music, robotics',
      correctionMode: 'intensive',
      tutorId: 'alex',
    },
    ['2026-11-27 with Alex (3 learner turns): "Hello, I want to prepare for seminar"']
  );

  assert.match(instruction, /You are Alex/);
  assert.match(instruction, /Name: Priya/);
  assert.match(instruction, /English level: Beginner/);
  assert.match(instruction, /Native language: Tamil/);
  assert.match(instruction, /Multilingual support \(Tamil\)/);
  assert.equal(instruction.includes('Telugu'), false);
  assert.match(instruction, /Intensive Learning/);
  assert.match(instruction, /uncertain speech transcription/i);
  assert.match(instruction, /seminar/);

  const greeting = buildGreetingPrompt({
    learnerName: 'Priya',
    nativeLanguage: 'Tamil',
    englishLevel: 'Beginner',
    tutorId: 'alex',
    learningGoal: 'College presentations',
  });
  assert.match(greeting, /Priya/);
  assert.match(greeting, /Alex/);
  assert.match(greeting, /Beginner/);
});

test('learnerMemory persists versioned preferences and genuine observations only', () => {
  const storage = new MemoryStorage();
  const initial = loadLearnerMemory(storage);
  assert.equal(initial.version, 1);
  assert.deepEqual(initial.observations, []);

  // Corrupt JSON recovers cleanly
  storage.setItem('ene2.learnerMemory.v1', '{bad-json');
  assert.equal(loadLearnerMemory(storage).profile.tutorId, 'maya');

  let state = updateLearnerProfile(initial, { tutorId: 'anand', nativeLanguage: 'Hindi' }, storage);
  assert.equal(loadLearnerMemory(storage).profile.tutorId, 'anand');
  assert.equal(loadLearnerMemory(storage).profile.nativeLanguage, 'Hindi');

  // Empty user turns produce no fake observation
  const emptyObs = buildGenuineSessionObservation(
    [{ id: '1', turnId: 1, role: 'tutor', text: 'Hello!', finalized: true, timestamp: 1 }],
    state.profile
  );
  assert.equal(emptyObs, null);

  // Real user turn creates a factual observation
  const realObs = buildGenuineSessionObservation(
    [{ id: '2', turnId: 2, role: 'user', text: 'I have an internship interview tomorrow.', finalized: true, timestamp: 2 }],
    state.profile
  );
  assert.ok(realObs && realObs.includes('Anand') && realObs.includes('internship interview'));

  state = appendGenuineObservation(state, realObs, storage);
  assert.equal(loadLearnerMemory(storage).observations.length, 1);

  state = clearLearnerObservations(state, storage);
  assert.equal(loadLearnerMemory(storage).observations.length, 0);

  const reset = resetLearnerMemory(storage);
  assert.equal(reset.profile.tutorId, 'maya');
  assert.equal(loadLearnerMemory(storage).profile.tutorId, 'maya');
});

test('LiveSessionBridge configures selected tutor voice, personalized instruction, and dynamic greeting', async () => {
  const ws = new MockBridgeWebSocket();
  let capturedConfig = null;
  let capturedCallbacks = null;
  const clientContents = [];

  const bridge = new LiveSessionBridge({
    ws,
    apiKey: 'test-key',
    resolveModel: async () => 'gemini-2.5-flash-native-audio-latest',
    connectLive: async ({ config, callbacks }) => {
      capturedConfig = config;
      capturedCallbacks = callbacks;
      return {
        sendClientContent: (p) => clientContents.push(p),
        sendRealtimeInput: () => {},
        close: () => {},
      };
    },
  });

  bridge.handleClientMessage(
    JSON.stringify({
      type: 'start',
      personalization: {
        profile: {
          learnerName: 'Karthik',
          nativeLanguage: 'Kannada',
          englishLevel: 'Advanced',
          learningGoal: 'Leadership meetings',
          correctionMode: 'conversation_first',
          tutorId: 'sofia',
        },
        observations: ['2026-11-26 with Sofia (2 learner turns): "Leading sprint reviews"'],
      },
    })
  );

  // Allow async start() to reach connectLive
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(capturedConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Zephyr');
  assert.match(capturedConfig.systemInstruction, /You are Sofia/);
  assert.match(capturedConfig.systemInstruction, /Kannada/);
  assert.match(capturedConfig.systemInstruction, /Conversation First/);

  const infoMsg = ws.sent.find((m) => m.type === 'session_info');
  assert.equal(infoMsg.tutorName, 'Sofia');
  assert.equal(infoMsg.voiceName, 'Zephyr');

  capturedCallbacks.onmessage({ setupComplete: { sessionId: 's-c' } });
  assert.equal(clientContents.length, 1);
  assert.match(clientContents[0].turns[0].parts[0].text, /Karthik/);
  assert.match(clientContents[0].turns[0].parts[0].text, /Sofia/);
  bridge.close('test_done');
});

test('ConversationController sends personalization payload once WebSocket opens', async () => {
  let mockWs;
  const controller = new ConversationController({
    getWsUrl: () => 'ws://localhost/ws/live',
    createAudioContext: () => ({ state: 'running', resume: async () => {}, close: async () => {} }),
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

  await controller.startCall({
    profile: sanitizeLearnerProfile({ tutorId: 'alex', nativeLanguage: 'Malayalam', englishLevel: 'Intermediate' }),
    observations: ['2026-11-27 with Alex (1 learner turns): "Prepare for interview"'],
  });

  mockWs.onopen();
  assert.equal(mockWs.sent.length, 1);
  assert.equal(mockWs.sent[0].type, 'start');
  assert.equal(mockWs.sent[0].personalization.profile.tutorId, 'alex');
  assert.equal(mockWs.sent[0].personalization.profile.nativeLanguage, 'Malayalam');
  controller.dispose();
});
