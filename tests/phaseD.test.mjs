import assert from 'node:assert/strict';
import test from 'node:test';
import { TUTOR_PROFILES, sanitizeLearnerProfile } from '../shared/personalization.mjs';
import {
  clearRecordedSessions,
  completeOnboarding,
  deleteRecordedSession,
  exportLearnerDataJson,
  loadLearnerMemory,
  recordCompletedSession,
} from '../src/storage/learnerMemory.ts';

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

test('TUTOR_PROFILES include realistic portrait paths and metadata for all 4 tutors', () => {
  for (const tutor of TUTOR_PROFILES) {
    assert.ok(tutor.avatarPath.startsWith('/tutors/'));
    assert.ok(tutor.personality.length > 0);
    assert.ok(tutor.teachingStyle.length > 0);
    assert.ok(tutor.specialization.length > 0);
  }
});

test('completeOnboarding updates onboardingCompleted and profile in versioned storage', () => {
  const storage = new MemoryStorage();
  const initial = loadLearnerMemory(storage);
  assert.equal(initial.onboardingCompleted, false);
  assert.equal(initial.sessions.length, 0);

  const next = completeOnboarding(
    initial,
    { learnerName: 'Ananya', nativeLanguage: 'Kannada', tutorId: 'sofia' },
    storage
  );
  assert.equal(next.onboardingCompleted, true);
  assert.equal(loadLearnerMemory(storage).onboardingCompleted, true);
  assert.equal(loadLearnerMemory(storage).profile.learnerName, 'Ananya');
  assert.equal(loadLearnerMemory(storage).profile.tutorId, 'sofia');
});

test('recordCompletedSession persists genuine sessions only and supports deletion and export', () => {
  const storage = new MemoryStorage();
  let state = loadLearnerMemory(storage);
  const profile = sanitizeLearnerProfile({ tutorId: 'anand', nativeLanguage: 'Telugu' });

  // Zero-second empty call is ignored rather than fabricating history
  state = recordCompletedSession(
    state,
    {
      startedAtMs: 1000,
      endedAtMs: 1500,
      profile,
      transcripts: [],
      status: 'completed',
    },
    storage
  );
  assert.equal(state.sessions.length, 0);

  // Real call with transcript is persisted
  state = recordCompletedSession(
    state,
    {
      startedAtMs: 10000,
      endedAtMs: 75000,
      profile,
      transcripts: [
        { id: '1', turnId: 1, role: 'tutor', text: 'Hello!', finalized: true, timestamp: 11000 },
        { id: '2', turnId: 2, role: 'user', text: 'Hi Anand!', finalized: true, timestamp: 20000 },
      ],
      status: 'completed',
    },
    storage
  );

  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].durationSeconds, 65);
  assert.equal(state.sessions[0].tutorName, 'Anand');
  assert.equal(state.sessions[0].transcripts.length, 2);

  const exported = JSON.parse(exportLearnerDataJson(state));
  assert.equal(exported.sessions.length, 1);

  state = deleteRecordedSession(state, state.sessions[0].id, storage);
  assert.equal(loadLearnerMemory(storage).sessions.length, 0);

  state = recordCompletedSession(
    state,
    {
      startedAtMs: 20000,
      endedAtMs: 30000,
      profile,
      transcripts: [{ id: '1', turnId: 1, role: 'tutor', text: 'Welcome', finalized: true, timestamp: 21000 }],
      status: 'error',
    },
    storage
  );
  assert.equal(state.sessions.length, 1);
  state = clearRecordedSessions(state, storage);
  assert.equal(loadLearnerMemory(storage).sessions.length, 0);
});
