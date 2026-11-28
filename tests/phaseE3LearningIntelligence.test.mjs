import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupabaseAuthHelper, AuthError } from '../server/auth/supabaseServer.mjs';
import { LearningPracticeService } from '../server/education/learningPracticeService.mjs';
import { createAppServer } from '../server/index.mjs';
import { GRAMMAR_TOPICS, getGrammarTopic, gradeObjectiveExercise } from '../shared/grammarCurriculum.mjs';
import {
  buildAdaptiveTutorMemorySummary,
  buildLearningRecommendations,
  createInitialLearningMemoryState,
  getEffectiveVocabularyStatus,
  ingestPhaseE2FeedbackIntoLearningMemory,
  recordGrammarPracticeAttempt,
  scheduleVocabularyReview,
  searchAndFilterVocabulary,
  upsertVocabularyRecord,
} from '../shared/learningMemory.mjs';
import { buildTutorSystemInstruction } from '../shared/personalization.mjs';
import {
  clearLocalLearningMemory,
  loadLocalLearningMemory,
  saveLocalLearningMemory,
} from '../src/learning/learningStorage.ts';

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

test('Vocabulary Vault deduplicates same meaning, keeps distinct word meanings separate, and supports search/filter', () => {
  const nowIso = '2026-11-28T10:00:00.000Z';
  let list = [];
  list = upsertVocabularyRecord(
    list,
    {
      wordOrExpression: 'run',
      simpleMeaning: 'move quickly on foot for exercise',
      naturalExample: 'I run in the park every morning.',
      usageExplanation: 'Everyday health and fitness',
      sourceType: 'used_by_learner',
    },
    nowIso
  );
  // Duplicate meaning must NOT add a second record
  list = upsertVocabularyRecord(
    list,
    {
      wordOrExpression: 'Run',
      simpleMeaning: 'move quickly on foot daily',
      naturalExample: 'We run together.',
      sourceType: 'manual',
    },
    nowIso
  );
  assert.equal(list.length, 1);

  // Different meaning of "run" (managing/operating) MUST stay separate
  list = upsertVocabularyRecord(
    list,
    {
      wordOrExpression: 'run',
      simpleMeaning: 'manage or operate a team or project',
      naturalExample: 'She runs the engineering team smoothly.',
      usageExplanation: 'Workplace meetings and leadership',
      sourceType: 'recommended_upgrade',
    },
    nowIso
  );
  assert.equal(list.length, 2);

  // Search & filtering
  assert.equal(searchAndFilterVocabulary(list, { query: 'operate' }).length, 1);
  assert.equal(searchAndFilterVocabulary(list, { category: 'workplace' }).length, 1);
  assert.equal(searchAndFilterVocabulary(list, { source: 'used_by_learner' }).length, 1);
});

test('Spaced repetition schedules intervals transparently from review outcomes and computes due status', () => {
  const baseMs = Date.parse('2026-11-01T10:00:00.000Z');
  const [item] = upsertVocabularyRecord(
    [],
    {
      wordOrExpression: 'clarify',
      simpleMeaning: 'explain clearly so there is no confusion',
      sourceType: 'manual',
    },
    new Date(baseMs).toISOString()
  );
  assert.equal(getEffectiveVocabularyStatus(item, baseMs), 'new');

  // Review 1: easy -> 1 day interval, learning (never auto-mastered)
  const r1 = scheduleVocabularyReview(item, 'easy', baseMs);
  assert.equal(r1.intervalDays, 1);
  assert.equal(r1.learningStatus, 'learning');
  assert.equal(getEffectiveVocabularyStatus(r1, baseMs + 25 * 3600 * 1000), 'due');

  // Review 2: easy -> 6 day interval, practiced
  const r2 = scheduleVocabularyReview(r1, 'easy', baseMs + 24 * 3600 * 1000);
  assert.equal(r2.intervalDays, 6);
  assert.equal(r2.learningStatus, 'practiced');

  // Review 3: forgotten -> resets to 1 day & learning
  const r3 = scheduleVocabularyReview(r2, 'forgotten', baseMs + 7 * 24 * 3600 * 1000);
  assert.equal(r3.intervalDays, 1);
  assert.equal(r3.repetitions, 0);
  assert.equal(r3.learningStatus, 'learning');
});

test('Grammar Studio covers all 11 topics and grades answers deterministically while accepting valid contractions and alternatives', () => {
  assert.ok(GRAMMAR_TOPICS.length >= 11);

  const tenseTopic = getGrammarTopic('verb_tense');
  const ex = tenseTopic.exercises.find((e) => e.id === 'vt-1');
  assert.equal(gradeObjectiveExercise(ex, 'went').correct, true);
  assert.equal(gradeObjectiveExercise(ex, 'go').correct, false);

  const proTopic = getGrammarTopic('pronouns');
  const proEx = proTopic.exercises[0];
  // Contraction equivalence accepted cleanly
  assert.equal(gradeObjectiveExercise(proEx, "I'm Kiran from Kochi.").correct, true);
  assert.equal(gradeObjectiveExercise(proEx, 'My name is Kiran, and I am from Kochi').correct, true);
});

test('Mistake Memory groups related errors by concept, ignores stylistic suggestions, and deduplicates repeat session imports', () => {
  let state = createInitialLearningMemoryState();

  const feedback1 = {
    analysisStatus: 'completed',
    sessionId: 'sess-e3-1',
    analysisTimestamp: '2026-11-28T10:00:00.000Z',
    grammarCorrections: [
      {
        originalSentence: 'Yesterday I go to college.',
        correctedSentence: 'Yesterday I went to college.',
        category: 'verb_tense',
        distinction: 'grammar_error',
        explanationEnglish: 'Use past tense "went" for yesterday.',
        explanationNative: null,
      },
      {
        // Optional improvement must NOT be recorded as a grammar mistake
        originalSentence: 'It is very nice.',
        correctedSentence: 'It is quite enjoyable.',
        category: 'word_usage',
        distinction: 'optional_improvement',
        explanationEnglish: 'Optional stylistic enhancement.',
        explanationNative: null,
      },
    ],
    vocabularyRecommendations: [],
  };

  state = ingestPhaseE2FeedbackIntoLearningMemory(state, feedback1);
  assert.equal(state.mistakes.length, 1);
  assert.equal(state.mistakes[0].occurrenceCount, 1);
  assert.equal(state.mistakes[0].status, 'isolated');

  // Re-importing the exact same sessionId must NOT double-count
  state = ingestPhaseE2FeedbackIntoLearningMemory(state, feedback1);
  assert.equal(state.mistakes[0].occurrenceCount, 1);

  // Second session with related past-time verb error groups into same concept -> recurring (2)
  state = ingestPhaseE2FeedbackIntoLearningMemory(state, {
    analysisStatus: 'completed',
    sessionId: 'sess-e3-2',
    analysisTimestamp: '2026-11-28T11:00:00.000Z',
    grammarCorrections: [
      {
        originalSentence: 'Last week I visit my friend.',
        correctedSentence: 'Last week I visited my friend.',
        category: 'verb_tense',
        distinction: 'grammar_error',
        explanationEnglish: 'Use past tense "visited" for last week.',
        explanationNative: null,
      },
    ],
    vocabularyRecommendations: [],
  });

  assert.equal(state.mistakes.length, 1);
  assert.equal(state.mistakes[0].conceptKey, 'verb_tense::simple_past');
  assert.equal(state.mistakes[0].occurrenceCount, 2);
  assert.equal(state.mistakes[0].status, 'recurring');

  // Practice attempt transitions status cleanly toward improving
  state = recordGrammarPracticeAttempt(state, {
    topicId: 'verb_tense',
    exerciseType: 'fill_blank',
    prompt: 'Yesterday I _____ home.',
    correct: true,
  });
  assert.equal(state.mistakes[0].practiceAttempts, 1);
  assert.equal(state.mistakes[0].successfulCorrections, 1);
  assert.equal(state.mistakes[0].status, 'improving');
});

test('Adaptive tutor memory respects consent, omits quotes when transcriptConsent=false, and handles guest local persistence', () => {
  const storage = new MemoryStorage();
  let state = createInitialLearningMemoryState();

  const feedback = {
    analysisStatus: 'completed',
    sessionId: 'sess-priv-1',
    analysisTimestamp: '2026-11-28T10:00:00.000Z',
    grammarCorrections: [
      {
        originalSentence: 'Yesterday I go to work.',
        correctedSentence: 'Yesterday I went to work.',
        category: 'verb_tense',
        distinction: 'grammar_error',
        explanationEnglish: 'Past tense',
        explanationNative: null,
      },
    ],
    vocabularyRecommendations: [
      {
        wordOrExpression: 'milestone',
        simpleMeaning: 'important point in progress',
        contextualExample: 'Reaching this milestone feels great.',
        appropriateUsage: 'Workplace',
        sourceType: 'recommended_upgrade',
        proficiencyFit: 'Intermediate',
      },
    ],
  };

  // educationalMemoryConsent=false blocks ingestion completely
  const blocked = ingestPhaseE2FeedbackIntoLearningMemory(state, feedback, {
    educationalMemoryConsent: false,
    transcriptConsent: true,
  });
  assert.equal(blocked.mistakes.length, 0);
  assert.equal(blocked.vocabulary.length, 0);

  // transcriptConsent=false records generalized mistake concept WITHOUT keeping original transcript quotes
  state = ingestPhaseE2FeedbackIntoLearningMemory(state, feedback, {
    educationalMemoryConsent: true,
    transcriptConsent: false,
  });
  assert.equal(state.mistakes.length, 1);
  assert.equal(state.mistakes[0].examples.length, 0);

  const disabledSummary = buildAdaptiveTutorMemorySummary(state, { educationalMemoryConsent: false });
  assert.equal(disabledSummary, null);

  const activeSummary = buildAdaptiveTutorMemorySummary(state, { educationalMemoryConsent: true });
  assert.ok(activeSummary);
  assert.ok(activeSummary.practiceVocabulary.includes('milestone'));

  const sysPrompt = buildTutorSystemInstruction(
    { nativeLanguage: 'Telugu', englishLevel: 'Intermediate', tutorId: 'maya' },
    [],
    activeSummary
  );
  assert.ok(sysPrompt.includes('Adaptive educational memory'));
  assert.ok(sysPrompt.includes('milestone'));

  // Guest storage round-trip and deletion
  saveLocalLearningMemory(state, storage);
  const loaded = loadLocalLearningMemory(storage);
  assert.equal(loaded.vocabulary.length, 1);
  const cleared = clearLocalLearningMemory(storage);
  assert.equal(cleared.vocabulary.length, 0);

  // Empty recommendations return optional beginner-friendly starters
  const emptyRecs = buildLearningRecommendations(createInitialLearningMemoryState(), { englishLevel: 'Beginner' });
  assert.ok(emptyRecs.length > 0);
  assert.equal(emptyRecs[0].personalized, false);
});

test('Practice service handles AI failures gracefully and /api/learning/state enforces user isolation and DB fallback', async () => {
  // Provider failure falls back cleanly to built-in curriculum without throwing
  const failingPractice = new LearningPracticeService({
    generateJson: async () => {
      throw new Error('429 quota exceeded');
    },
  });
  const genFallback = await failingPractice.generatePersonalizedExercises({
    topicId: 'verb_tense',
    englishLevel: 'Beginner',
    nativeLanguage: 'Telugu',
  });
  assert.equal(genFallback.source, 'curriculum_fallback');
  assert.ok(genFallback.exercises.length >= 2);

  const evalFallback = await failingPractice.evaluateWrittenResponse({
    topicId: 'verb_tense',
    promptText: 'Describe yesterday',
    userResponse: 'Yesterday I went to the store.',
    englishLevel: 'Beginner',
    nativeLanguage: 'English',
  });
  assert.equal(evalFallback.available, false);
  assert.equal(evalFallback.evaluatedBy, 'unavailable');

  // Unmigrated / restricted Supabase tables degrade cleanly without claiming cloud sync
  const supaHelper = createSupabaseAuthHelper({
    env: { url: 'https://x.supabase.co', anonKey: 'a', serviceRoleKey: '', authConfigured: true, adminConfigured: false, googleOAuthConfigured: false },
    createClient: () => ({}),
  });
  const mockDeniedClient = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ error: { code: '42501', message: 'permission denied' } }), order: () => ({ limit: async () => ({ error: { code: '42501' } }) }) }) }),
      upsert: async () => ({ error: { code: '42501', message: 'permission denied' } }),
    }),
  };
  const missingCloud = await supaHelper.getLearningState(mockDeniedClient, 'u-1');
  assert.equal(missingCloud.cloudReady, false);
  const failedSave = await supaHelper.saveLearningState(mockDeniedClient, 'u-1', { state: createInitialLearningMemoryState() });
  assert.equal(failedSave.cloudSynced, false);

  // HTTP /api/learning/state user isolation check
  const store = new Map();
  const srv = await createAppServer({
    port: 0,
    authHelper: {
      env: { authConfigured: true, googleOAuthConfigured: false, adminConfigured: false, guestMaxSessionsPerHour: 5, guestMaxSessionSeconds: 600 },
      verifyToken: async (tok) => {
        if (tok === 'tok-alice') return { user: { id: 'alice' }, userClient: 'alice' };
        if (tok === 'tok-bob') return { user: { id: 'bob' }, userClient: 'bob' };
        throw new AuthError(401, 'INVALID_TOKEN', 'Invalid token');
      },
      getLearningState: async (_c, uid) => ({ cloudReady: true, state: store.get(uid) || null }),
      saveLearningState: async (_c, uid, body) => {
        store.set(uid, body.state);
        return { cloudSynced: true };
      },
      clearLearningState: async (_c, uid) => {
        store.delete(uid);
        return { cleared: true };
      },
    },
  });

  try {
    const unauth = await fetch(`http://127.0.0.1:${srv.port}/api/learning/state`);
    assert.equal(unauth.status, 401);

    const stateA = createInitialLearningMemoryState();
    stateA.vocabulary = upsertVocabularyRecord([], { wordOrExpression: 'concise', simpleMeaning: 'brief and clear' });
    await fetch(`http://127.0.0.1:${srv.port}/api/learning/state`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer tok-alice', 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: stateA, educationalMemoryConsent: true }),
    });

    const bobRes = await fetch(`http://127.0.0.1:${srv.port}/api/learning/state`, {
      headers: { Authorization: 'Bearer tok-bob' },
    }).then((r) => r.json());
    assert.equal(bobRes.state, null);

    const aliceRes = await fetch(`http://127.0.0.1:${srv.port}/api/learning/state`, {
      headers: { Authorization: 'Bearer tok-alice' },
    }).then((r) => r.json());
    assert.equal(aliceRes.state.vocabulary[0].wordOrExpression, 'concise');
  } finally {
    await srv.closeAll();
  }
});
