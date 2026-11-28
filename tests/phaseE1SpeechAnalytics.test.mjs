import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupabaseAuthHelper } from '../server/auth/supabaseServer.mjs';
import { estimatePitchYin, summarizePitchSamples } from '../src/analytics/pitchEstimator.ts';
import { SpeechAnalyticsSession } from '../src/analytics/speechAnalyticsEngine.ts';
import {
  analyzeFillerCandidates,
  computeTranscriptMetrics,
  deduplicateFinalizedTranscripts,
} from '../src/analytics/transcriptMetrics.ts';
import { float32ToPcm16Bytes } from '../src/audio/pcmCodec.ts';
import {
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

function makeSinePcm16Buffer(freqHz, sampleCount = 512, amplitude = 0.25, sampleRate = 16000) {
  const f32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    f32[i] = amplitude * Math.sin((2 * Math.PI * freqHz * i) / sampleRate);
  }
  const bytes = float32ToPcm16Bytes(f32);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function makeNoisePcm16Buffer(sampleCount = 512, amplitude = 0.2) {
  const f32 = new Float32Array(sampleCount);
  let seed = 1337;
  for (let i = 0; i < sampleCount; i++) {
    seed = (seed * 16807) % 2147483647;
    f32[i] = ((seed / 2147483647) * 2 - 1) * amplitude;
  }
  const bytes = float32ToPcm16Bytes(f32);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test('YIN pitch estimator detects voiced F0 accurately and rejects silence, noise, and clipped/invalid frames', () => {
  const sr = 16000;
  const voiced = new Float32Array(1024);
  for (let i = 0; i < voiced.length; i++) {
    voiced[i] = 0.3 * Math.sin((2 * Math.PI * 165 * i) / sr);
  }
  const est = estimatePitchYin(voiced, sr);
  assert.equal(est.valid, true);
  assert.ok(est.frequencyHz !== null && Math.abs(est.frequencyHz - 165) < 2.0, `Expected ~165Hz, got ${est.frequencyHz}`);

  // Reject silent audio
  const silent = new Float32Array(1024);
  assert.equal(estimatePitchYin(silent, sr).valid, false);

  // Reject NaN / invalid audio
  const bad = new Float32Array(1024);
  bad[10] = Number.NaN;
  assert.equal(estimatePitchYin(bad, sr).valid, false);

  // Reject clipped square-ish signal
  const clipped = new Float32Array(1024).fill(1);
  assert.equal(estimatePitchYin(clipped, sr).valid, false);

  // Insufficient frame count produces null metrics rather than fabricated numbers
  const insufficient = summarizePitchSamples([165, 166, 164], 5, 2, true);
  assert.equal(insufficient.pitchMeanHz, null);
  assert.equal(insufficient.pitchQuality, 'insufficient');
});

test('SpeechAnalyticsSession computes speaking duration, meaningful pauses, pitch, and excludes mute/tutor/disconnect gaps', () => {
  const start = 10_000;
  const session = new SpeechAnalyticsSession(start, { useWorker: false });
  session.setModalityContext({ mode: 'voice', micPermissionGranted: true });

  // Tutor greeting (0ms -> 1500ms) - must NOT count as learner hesitation
  session.recordStateTransition({ state: 'GREETING', connected: true, micMuted: false, tutorPlaying: true, timestampMs: start });
  // Echo frame during tutor playback must be filtered
  session.ingestMicChunk(makeSinePcm16Buffer(190, 512, 0.04), 0.028, start + 500);

  // Enter LISTENING at 1500ms
  session.recordStateTransition({ state: 'LISTENING', connected: true, micMuted: false, tutorPlaying: false, timestampMs: start + 1500 });

  // Learner speaks burst 1: ~480ms (15 chunks of 32ms at 160Hz)
  for (let i = 0; i < 15; i++) {
    session.ingestMicChunk(makeSinePcm16Buffer(160, 512, 0.25), 0.17, start + 1600 + i * 32);
  }

  // Silence gap >= 400ms (800ms pause inside learner turn) -> 1 meaningful pause!
  for (let i = 0; i < 10; i++) {
    session.ingestMicChunk(makeNoisePcm16Buffer(512, 0.002), 0.001, start + 2100 + i * 80);
  }

  // Learner speaks burst 2: ~480ms (15 chunks of 32ms at 175Hz)
  for (let i = 0; i < 15; i++) {
    session.ingestMicChunk(makeSinePcm16Buffer(175, 512, 0.25), 0.17, start + 2950 + i * 32);
  }

  // User mutes microphone (3500ms -> 5500ms) -> 2s muted, 0 extra pauses!
  session.recordStateTransition({ state: 'LISTENING', connected: true, micMuted: true, tutorPlaying: false, timestampMs: start + 3500 });
  session.ingestMicChunk(makeSinePcm16Buffer(160, 512, 0.25), 0.17, start + 4000);

  // Disconnected / reconnecting (5500ms -> 6500ms) -> 1s disconnected, 0 extra pauses!
  session.recordStateTransition({ state: 'CONNECTING', connected: false, micMuted: false, tutorPlaying: false, timestampMs: start + 5500 });

  session.recordResponseLatency(620);

  const summary = session.finalize({
    sessionId: 'sess-e1-1',
    endedAtMs: start + 7000,
    tutorId: 'maya',
    nativeLanguage: 'Telugu',
    participantId: 'P-123456',
    learnerIdPresent: true,
    transcriptConsent: true,
    analyticsConsent: true,
    studyConsent: false,
    transcripts: [
      { id: 't1', turnId: 1, role: 'tutor', text: 'Hello! How was your morning?', finalized: true, timestamp: start + 500 },
      { id: 't2', turnId: 2, role: 'user', text: 'Um, I went for a walk and I like coffee.', finalized: true, timestamp: start + 3000 },
    ],
  });

  assert.equal(summary.timestamps.totalDurationSeconds, 7);
  assert.ok(summary.speechMeasurements.tutorSpeakingSeconds >= 1.4);
  assert.ok(summary.speechMeasurements.mutedDurationSeconds >= 1.9);
  assert.ok(summary.speechMeasurements.disconnectedDurationSeconds >= 0.9);
  assert.ok(summary.speechMeasurements.learnerSpeakingSeconds > 0.8 && summary.speechMeasurements.learnerSpeakingSeconds < 1.8);
  assert.equal(summary.speechMeasurements.meaningfulPauseCount, 1);
  assert.ok(summary.speechMeasurements.averagePauseDurationSeconds >= 0.6);
  assert.equal(summary.audioMeasurements.echoSuppressedFrames, 1);
  assert.ok(summary.audioMeasurements.pitchMeanHz !== null && summary.audioMeasurements.pitchMeanHz > 140 && summary.audioMeasurements.pitchMeanHz < 190);
  assert.equal(summary.speechMeasurements.tutorResponseLatencyAvgMs, 620);
  assert.equal(summary.transcriptMeasurements.definiteFillerCount, 1); // "Um"
  assert.equal(summary.transcriptMeasurements.uncertainFillerCount, 0); // "I like coffee" is grammatical, NOT a filler!
  assert.ok(summary.timelineSegments.some((s) => s.role === 'learner'));
  assert.ok(summary.timelineSegments.some((s) => s.role === 'pause'));
  assert.ok(summary.timelineSegments.some((s) => s.role === 'muted'));
  assert.ok(summary.timelineSegments.some((s) => s.role === 'disconnected'));
});

test('Transcript analytics deduplicate duplicate finalized turns, compute WPM, guard bilingual non-Latin speech, and separate fillers', () => {
  const entries = [
    { id: 'u1', turnId: 2, role: 'user', text: 'Um actually I practice speaking English every morning.', finalized: true, timestamp: 1000 },
    // Duplicate finalized turnId chunk must NOT double-count words
    { id: 'u1-dup', turnId: 2, role: 'user', text: 'Um actually I practice speaking English every morning.', finalized: true, timestamp: 1100 },
    // Intentional repeated words inside another turn stay preserved
    { id: 'u2', turnId: 3, role: 'user', text: 'Yes yes I really like this idea.', finalized: true, timestamp: 2000 },
  ];

  const deduped = deduplicateFinalizedTranscripts(entries);
  assert.equal(deduped.length, 2);

  // 15 words over 6 seconds (0.1 min) = 150 WPM
  const metrics = computeTranscriptMetrics(entries, 6);
  assert.equal(metrics.learnerTurns, 2);
  assert.equal(metrics.learnerWordCount, 15);
  assert.equal(metrics.speakingRateWpm, 150);
  assert.equal(metrics.speakingRateReliable, true);
  assert.equal(metrics.definiteFillerCount, 1); // "Um"
  assert.equal(metrics.uncertainFillerCount, 1); // "actually" ("like" in "like this" excluded)

  const fillers = analyzeFillerCandidates(['Like, you know, I would like a coffee.']);
  assert.equal(fillers.uncertainCount, 2); // clause-initial "Like," and "you know", NOT "would like"

  // Predominantly non-Latin speech withholds unreliable English WPM
  const teluguOnly = computeTranscriptMetrics(
    [{ id: 't1', turnId: 1, role: 'user', text: 'నాకు తెలుగు చాలా ఇష్టం అండి', finalized: true, timestamp: 3000 }],
    5
  );
  assert.equal(teluguOnly.multilingualOrNonLatinDetected, true);
  assert.equal(teluguOnly.speakingRateWpm, null);
  assert.equal(teluguOnly.speakingRateReliable, false);
});

test('Text-only sessions mark acoustic metrics not_applicable while measuring text turns and latency', () => {
  const session = new SpeechAnalyticsSession(20_000, { useWorker: false });
  session.setModalityContext({ mode: 'text', micPermissionGranted: false });
  session.recordStateTransition({ state: 'LISTENING', connected: true, micMuted: false, tutorPlaying: false, timestampMs: 20_500 });
  session.recordResponseLatency(450);

  const summary = session.finalize({
    sessionId: 'sess-text-only',
    endedAtMs: 30_000,
    tutorId: 'alex',
    nativeLanguage: 'Hindi',
    participantId: 'P-TEXT01',
    learnerIdPresent: false,
    transcriptConsent: true,
    analyticsConsent: true,
    studyConsent: true,
    transcripts: [
      { id: '1', turnId: 1, role: 'tutor', text: 'Hi, type any question!', finalized: true, timestamp: 21_000 },
      { id: '2', turnId: 2, role: 'user', text: 'Could you help me prepare for an interview?', finalized: true, timestamp: 24_000 },
    ],
  });

  assert.equal(summary.interactionMode, 'text');
  assert.equal(summary.speechMeasurements.learnerSpeakingSeconds, null);
  assert.equal(summary.speechMeasurements.meaningfulPauseCount, null);
  assert.equal(summary.transcriptMeasurements.speakingRateWpm, null);
  assert.equal(summary.audioMeasurements.pitchMeanHz, null);
  assert.equal(summary.audioMeasurements.pitchQuality, 'not_applicable');
  assert.equal(summary.availability.pitch, 'not_applicable');
  assert.equal(summary.availability.learnerSpeakingDuration, 'not_applicable');
  assert.equal(summary.transcriptMeasurements.learnerWordCount, 8);
  assert.equal(summary.speechMeasurements.tutorResponseLatencyAvgMs, 450);
});

test('Consent controls block persisted analytics when analyticsConsent=false and HAI study export excludes PII and raw transcripts', () => {
  const storage = new MemoryStorage();
  const baseSession = new SpeechAnalyticsSession(1000, { useWorker: false });
  const analyticsRecord = baseSession.finalize({
    sessionId: 'sess-1000',
    endedAtMs: 11_000,
    tutorId: 'maya',
    nativeLanguage: 'Telugu',
    participantId: 'P-CONSENT',
    learnerIdPresent: true,
    transcriptConsent: true,
    analyticsConsent: false,
    studyConsent: true,
    transcripts: [{ id: '1', turnId: 1, role: 'user', text: 'Private learner words', finalized: true, timestamp: 2000 }],
  });

  // 1. analyticsConsent=false does NOT persist analytics to session history
  let state = createInitialMemoryState();
  state.analyticsConsent = false;
  state.studyConsent = true;
  state.profile.learnerName = 'Sensitive Name';

  state = recordCompletedSession(
    state,
    {
      startedAtMs: 1000,
      endedAtMs: 11_000,
      profile: state.profile,
      transcripts: [{ id: '1', turnId: 1, role: 'user', text: 'Private learner words', finalized: true, timestamp: 2000 }],
      status: 'completed',
      analytics: analyticsRecord,
    },
    storage
  );
  assert.equal(state.sessions[0].analytics, null);

  // 2. analyticsConsent=true persists metrics, and study export strips PII & transcripts
  state.analyticsConsent = true;
  state = recordCompletedSession(
    state,
    {
      startedAtMs: 2000,
      endedAtMs: 12_000,
      profile: state.profile,
      transcripts: [{ id: '2', turnId: 1, role: 'user', text: 'Secret raw speech line', finalized: true, timestamp: 3000 }],
      status: 'completed',
      analytics: analyticsRecord,
    },
    storage
  );
  assert.ok(state.sessions[0].analytics !== null);

  const exportedRaw = exportStudyDataJson(state);
  const exported = JSON.parse(exportedRaw);
  assert.equal(exported.studySchemaVersion, 3);
  assert.ok(exported.sessions[0].analytics);
  assert.equal(exportedRaw.includes('Sensitive Name'), false);
  assert.equal(exportedRaw.includes('Secret raw speech line'), false);
});

test('ConversationController cleans up analytics on endCall/dispose and Supabase saveSession falls back gracefully without analytics_summary column', async () => {
  const controller = new ConversationController({
    analyticsUseWorker: false,
    getWsUrl: () => 'ws://localhost/ws/live',
    checkMicPermission: async () => 'granted',
    fetchHealth: async () => ({ ok: true }),
    createAudioContext: () => ({
      state: 'running',
      resume: async () => {},
      close: async () => {},
    }),
    createAudioPlayer: () => ({
      enqueue: () => {},
      interrupt: () => {},
      getStatus: () => ({ status: 'idle', activeNodes: 0, generation: 0 }),
      dispose: () => {},
    }),
    createWebSocket: () => ({
      readyState: 1,
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
      send: () => {},
      close: () => {},
    }),
  });

  await controller.startCall(undefined, { mode: 'guest' }, { requireMic: false, modality: 'text' });
  controller.endCall();
  const finalized = controller.finalizeAnalytics({
    tutorId: 'maya',
    nativeLanguage: 'Telugu',
    participantId: 'P-CTRL',
    learnerIdPresent: false,
    transcriptConsent: true,
    analyticsConsent: true,
    studyConsent: false,
  });
  assert.ok(finalized);
  assert.equal(finalized.interactionMode, 'text');
  controller.dispose();

  // Supabase fallback test when analytics_summary column has not been migrated yet
  const upsertCalls = [];
  const mockClient = {
    from: () => ({
      upsert: async (row) => {
        upsertCalls.push(Object.keys(row));
        if ('analytics_summary' in row) {
          return { error: { code: 'PGRST204', message: "Could not find the 'analytics_summary' column" } };
        }
        return { error: null };
      },
    }),
  };

  const helper = createSupabaseAuthHelper({
    env: {
      url: 'https://example.supabase.co',
      anonKey: 'anon',
      serviceRoleKey: '',
      authConfigured: true,
      adminConfigured: false,
      googleOAuthConfigured: false,
      guestMaxSessionsPerHour: 5,
      guestMaxSessionSeconds: 600,
    },
    createClient: () => mockClient,
  });

  const res = await helper.saveSession(mockClient, 'user-1', {
    id: 'sess-fallback',
    startedAt: new Date(1000).toISOString(),
    endedAt: new Date(5000).toISOString(),
    durationSeconds: 4,
    tutorId: 'maya',
    tutorName: 'Maya',
    status: 'completed',
    saveAnalytics: true,
    analytics: finalized,
  });
  assert.equal(upsertCalls.length, 2);
  assert.equal(res.saved, true);
  assert.equal(res.analyticsPersisted, false);
});
