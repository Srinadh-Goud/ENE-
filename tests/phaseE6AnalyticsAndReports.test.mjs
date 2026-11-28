import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthError, createSupabaseAuthHelper } from '../server/auth/supabaseServer.mjs';
import { createAppServer } from '../server/index.mjs';
import {
  ANALYTICS_REPORT_METHODOLOGY_VERSION,
  aggregateLearnerProgress,
  buildSessionReport,
  exportLearningSummaryJson,
  exportPhaseE6ResearchDatasetJson,
  exportSummaryCsv,
  resolveDateRangeBounds,
} from '../shared/learnerAnalytics.mjs';

function makeVoiceSession({
  id,
  startedAt,
  durationSeconds = 120,
  speakingSeconds = 60,
  wordCount = 120,
  wpmReliable = true,
  pauseCount = 4,
  pauseDur = 4.0,
  pitchMean = 160,
  pitchStd = 18,
  tutorLatency = 420,
  grammarErrors = [],
  roleplayContext = null,
}) {
  return {
    id,
    startedAt,
    endedAt: startedAt,
    durationSeconds,
    tutorId: 'maya',
    tutorName: 'Maya',
    status: 'completed',
    transcripts: [
      { id: `${id}-u1`, turnId: 1, role: 'user', text: 'Sample transcript text', timestamp: Date.parse(startedAt), finalized: true },
    ],
    roleplayContext,
    analytics: {
      analyticsSchemaVersion: 1,
      sessionId: id,
      participantId: 'P-TEST1234',
      learnerIdPresent: false,
      interactionMode: 'voice',
      tutorId: 'maya',
      nativeLanguage: 'Telugu',
      timestamps: { startedAt, endedAt: startedAt, totalDurationSeconds: durationSeconds },
      speechMeasurements: {
        learnerSpeakingSeconds: speakingSeconds,
        tutorSpeakingSeconds: 30,
        learnerTurns: 4,
        tutorTurns: 4,
        meaningfulPauseCount: pauseCount,
        totalPauseDurationSeconds: pauseDur,
        averagePauseDurationSeconds: pauseCount > 0 ? pauseDur / pauseCount : null,
        pauseFrequencyPerSpeakingMinute: speakingSeconds > 0 ? pauseCount / (speakingSeconds / 60) : null,
        tutorResponseLatencyAvgMs: tutorLatency,
        tutorResponseLatencySamplesMs: [tutorLatency],
        mutedDurationSeconds: 0,
        disconnectedDurationSeconds: 0,
      },
      transcriptMeasurements: {
        learnerWordCount: wordCount,
        tutorWordCount: 100,
        speakingRateWpm: speakingSeconds > 0 ? wordCount / (speakingSeconds / 60) : null,
        speakingRateReliable: wpmReliable,
        speakingRateNote: null,
        multilingualOrNonLatinDetected: false,
        definiteFillerCount: 2,
        uncertainFillerCount: 1,
        fillerCandidates: [],
      },
      audioMeasurements: {
        pitchMeanHz: pitchMean,
        pitchMedianHz: pitchMean,
        pitchStdDevHz: pitchStd,
        pitchRangeHz: 45,
        validVoicedFrameCount: 40,
        analyzedFrameCount: 60,
        rejectedFrameCount: 5,
        pitchQuality: 'good',
        noiseFloorRms: 0.01,
        echoSuppressedFrames: 0,
      },
      timelineSegments: [],
      dataQuality: { micPermissionGranted: true, audioChunksAnalyzed: 50, transcriptFinalizedTurns: 8, notes: ['E1 note'] },
      availability: {},
      consent: { transcriptConsent: true, analyticsConsent: true, studyConsent: false },
    },
    feedback: {
      feedbackSchemaVersion: 1,
      sessionId: id,
      analysisStatus: 'completed',
      scenarioLabel: roleplayContext?.scenarioTitle || 'Everyday conversation',
      conversationSummary: 'Practiced smoothly.',
      strengths: [{ point: 'Clear intent', evidenceQuote: 'Sample transcript text' }],
      grammarCorrections: grammarErrors,
      naturalAlternatives: [],
      vocabularyRecommendations: [],
      contentObservations: [],
      speechObservations: [],
      improvementPriorities: ['Review verb tenses'],
      recommendedExercises: [{ title: 'Verb Tense Drill', instruction: 'Complete 3 items', targetArea: 'grammar' }],
      dataQuality: { finalizedLearnerTurnCount: 4, finalizedTutorTurnCount: 4, learnerWordCount: wordCount, phaseE1Available: true, transcriptTruncatedForContext: false, notes: [] },
      consent: { transcriptConsent: true, analyticsConsent: true, feedbackConsent: true, studyConsent: false },
    },
  };
}

test('Date filtering and local timezone boundaries isolate today, last7, last30, and custom ranges accurately', () => {
  const now = new Date(2026, 10, 28, 12, 0, 0); // Nov 28, 2026 12:00 local
  const todayBounds = resolveDateRangeBounds({ preset: 'today' }, now);
  const customBounds = resolveDateRangeBounds(
    { preset: 'custom', customStart: '2026-11-20', customEnd: '2026-11-25' },
    now
  );

  assert.ok(todayBounds.startMs !== null && todayBounds.endMs !== null);
  assert.equal(new Date(todayBounds.startMs).getDate(), 28);
  assert.equal(new Date(customBounds.startMs).getDate(), 20);
  assert.equal(new Date(customBounds.endMs).getDate(), 25);

  const sessions = [
    makeVoiceSession({ id: 's-today', startedAt: new Date(2026, 10, 28, 9, 30, 0).toISOString() }),
    makeVoiceSession({ id: 's-old', startedAt: new Date(2026, 9, 10, 9, 30, 0).toISOString() }),
  ];

  const todaySummary = aggregateLearnerProgress({
    memory: { profile: {}, sessions },
    dateRange: { preset: 'today' },
    nowDate: now,
  });
  assert.equal(todaySummary.overview.totalCompletedConversations, 1);

  const allSummary = aggregateLearnerProgress({
    memory: { profile: {}, sessions },
    dateRange: { preset: 'all' },
    nowDate: now,
  });
  assert.equal(allSummary.overview.totalCompletedConversations, 2);
});

test('Unified aggregator deduplicates duplicate session IDs and computes exact weighted speaking rate & pause metrics', () => {
  const now = new Date('2026-11-28T12:00:00.000Z');
  // Session A: 30s speaking, 60 words (120 WPM), 2 pauses total 2.0s
  // Session B: 90s speaking, 120 words (80 WPM), 4 pauses total 10.0s
  // Naive WPM average = (120+80)/2 = 100 WPM.
  // Exact Weighted WPM = (60+120) / ((30+90)/60) = 180 / 2.0 = 90 WPM!
  // Weighted Avg Pause Duration = (2+10)/(2+4) = 12/6 = 2.0s
  // Weighted Pause Frequency = 6 / 2.0 min = 3.0 pauses/min
  const sessA = makeVoiceSession({
    id: 'dup-id',
    startedAt: '2026-11-28T08:00:00.000Z',
    speakingSeconds: 30,
    wordCount: 60,
    pauseCount: 2,
    pauseDur: 2.0,
    grammarErrors: [{ distinction: 'grammar_error', category: 'verb_tense' }],
  });
  const sessB = makeVoiceSession({
    id: 'sess-b',
    startedAt: '2026-11-28T10:00:00.000Z',
    speakingSeconds: 90,
    wordCount: 120,
    pauseCount: 4,
    pauseDur: 10.0,
    grammarErrors: [
      { distinction: 'grammar_error', category: 'articles' },
      { distinction: 'optional_improvement', category: 'word_usage' }, // ignored in error rate!
    ],
  });
  const textSess = {
    id: 'sess-text',
    startedAt: '2026-11-28T11:00:00.000Z',
    endedAt: '2026-11-28T11:02:00.000Z',
    durationSeconds: 120,
    tutorId: 'maya',
    tutorName: 'Maya',
    status: 'completed',
    transcripts: [],
    analytics: {
      analyticsSchemaVersion: 1,
      sessionId: 'sess-text',
      interactionMode: 'text',
      speechMeasurements: { learnerSpeakingSeconds: null, learnerTurns: 3, tutorTurns: 3 },
      transcriptMeasurements: { learnerWordCount: 40, speakingRateWpm: null, speakingRateReliable: false },
      audioMeasurements: { pitchMeanHz: null, pitchQuality: 'not_applicable' },
    },
  };

  const agg = aggregateLearnerProgress({
    memory: { profile: {}, sessions: [sessA, sessA, sessB, textSess] }, // includes duplicate sessA!
    nowDate: now,
  });

  assert.equal(agg.methodologyVersion, ANALYTICS_REPORT_METHODOLOGY_VERSION);
  assert.equal(agg.overview.totalCompletedConversations, 3); // deduplicated
  assert.equal(agg.speakingAnalytics.totalLearnerSpeakingSeconds, 120);
  assert.equal(agg.speakingAnalytics.weightedSpeakingRateWpm, 90);
  assert.equal(agg.speakingAnalytics.weightedAvgPauseDurationSeconds, 2);
  assert.equal(agg.speakingAnalytics.weightedPauseFrequencyPerMinute, 3);
  assert.ok(agg.speakingAnalytics.comparabilityWarnings.some((w) => /multiple interaction modalities/i.test(w)));

  // Normalized grammar: 2 confirmed errors / (60+120 = 180 words) * 100 = 1.11 per 100 words
  assert.equal(agg.grammarProgress.totalConfirmedErrorsInRange, 2);
  assert.equal(agg.grammarProgress.normalizedErrorsPer100Words, 1.11);
  assert.equal(agg.grammarProgress.insufficientComparisonData, false);
});

test('Empty guest state reports zero/null cleanly without fabricated metrics, and deleting records updates totals', () => {
  const emptyAgg = aggregateLearnerProgress({
    memory: { profile: {}, sessions: [] },
    learningMemory: { vocabulary: [], mistakes: [], exerciseAttempts: [] },
    practiceMemory: { bridgeHistory: [], pronunciationHistory: [], recognitionMismatches: [] },
    adaptiveMemory: { roleplaySessions: [], completedActivityIds: [] },
  });

  assert.equal(emptyAgg.overview.totalCompletedConversations, 0);
  assert.equal(emptyAgg.overview.totalLearnerSpeakingSeconds, null);
  assert.equal(emptyAgg.speakingAnalytics.weightedSpeakingRateWpm, null);
  assert.equal(emptyAgg.grammarProgress.normalizedErrorsPer100Words, null);
  assert.equal(emptyAgg.grammarProgress.insufficientComparisonData, true);

  // Integrating E3/E4/E5 + deleting a session
  const s1 = makeVoiceSession({
    id: 'rp-1',
    startedAt: '2026-11-28T09:00:00.000Z',
    roleplayContext: { scenarioId: 'career-internship-interview', scenarioTitle: 'Internship Interview', category: 'career', difficulty: 'Intermediate', objectives: ['Clarity'] },
  });
  const aggWithAll = aggregateLearnerProgress({
    memory: { profile: {}, sessions: [s1] },
    learningMemory: {
      vocabulary: [{ id: 'v1', wordOrExpression: 'clarify', learningStatus: 'due', dateAdded: '2026-11-28T09:00:00.000Z', nextReviewAt: '2020-01-01T00:00:00.000Z', revisionHistory: [{ reviewedAt: '2026-11-28T09:10:00.000Z', outcome: 'easy', nextIntervalDays: 3 }] }],
      mistakes: [],
      exerciseAttempts: [
        { id: 'g1', topicId: 'verb_tense', correct: true, attemptedAt: '2026-11-28T09:05:00.000Z' },
        { id: 'g2', topicId: 'articles', correct: false, attemptedAt: '2026-11-28T09:06:00.000Z' },
      ],
    },
    practiceMemory: {
      bridgeHistory: [{ id: 'b1', sourceLanguage: 'Telugu', inputModality: 'voice', naturalEnglish: 'Could you clarify?', semanticMatch: true, practicedAt: '2026-11-28T09:15:00.000Z' }],
      pronunciationHistory: [{ id: 'p1', targetText: 'schedule', category: 'word', alignment: { assessmentStatus: 'matched' }, practicedAt: '2026-11-28T09:20:00.000Z' }],
      recognitionMismatches: [{ word: 'comfortable', count: 2, lastSeenAt: '2026-11-28T09:20:00.000Z', note: 'mismatch' }],
    },
    adaptiveMemory: {
      completedActivityIds: ['act-1'],
      roleplaySessions: [{ id: 'rp-1', scenarioId: 'career-internship-interview', scenarioTitle: 'Internship Interview', category: 'career', difficulty: 'Intermediate', interactionModality: 'voice', durationSeconds: 120, completedAt: '2026-11-28T09:02:00.000Z' }],
    },
  });

  assert.equal(aggWithAll.vocabularyProgress.totalSaved, 1);
  assert.equal(aggWithAll.vocabularyProgress.completedRevisionsInRange, 1);
  assert.equal(aggWithAll.vocabularyProgress.successfulRevisionsInRange, 1);
  assert.equal(aggWithAll.grammarProgress.correctExercisesCount, 1);
  assert.equal(aggWithAll.grammarProgress.incorrectExercisesCount, 1);
  assert.equal(aggWithAll.practiceHistory.pronunciationMatchedCount, 1);
  assert.equal(aggWithAll.practiceHistory.bridgeVoiceCount, 1);
  assert.equal(aggWithAll.roleplayProgress.completedCount, 1);

  // Removing s1 from sessions updates conversation count to 0 cleanly
  const afterDelete = aggregateLearnerProgress({
    memory: { profile: {}, sessions: [] },
    learningMemory: {},
  });
  assert.equal(afterDelete.overview.totalCompletedConversations, 0);
});

test('Session report, CSV/JSON exports, and consent-gated HAI research export exclude PII & raw transcripts', () => {
  const s1 = makeVoiceSession({
    id: 'sess-export-1',
    startedAt: '2026-11-28T09:00:00.000Z',
    roleplayContext: { scenarioId: 'career-internship-interview', scenarioTitle: 'Internship Interview', category: 'career', difficulty: 'Intermediate', objectives: ['Relevance', 'Clarity'] },
  });

  // Consent-respecting session report
  const restrictedReport = buildSessionReport({
    session: s1,
    profile: { nativeLanguage: 'Telugu' },
    consent: { transcriptConsent: false, analyticsConsent: false, feedbackConsent: false },
  });
  assert.equal(restrictedReport.measuredSpeechAnalytics, null);
  assert.equal(restrictedReport.educationalObservations, null);
  assert.equal(restrictedReport.transcriptAvailable, false);

  const fullReport = buildSessionReport({
    session: s1,
    profile: { nativeLanguage: 'Telugu' },
    consent: { transcriptConsent: true, analyticsConsent: true, feedbackConsent: true },
  });
  assert.equal(fullReport.overview.scenarioTitle, 'Internship Interview');
  assert.equal(fullReport.overview.roleplayObjectives.length, 2);

  // CSV export check
  const csv = exportSummaryCsv({
    memory: { profile: { learnerName: 'PrivateUserName' }, sessions: [s1] },
  });
  assert.match(csv, /^sessionId,startedAt,tutorId/m);
  assert.match(csv, /sess-export-1/);
  assert.doesNotMatch(csv, /Sample transcript text/);
  assert.doesNotMatch(csv, /PrivateUserName/);

  // Personal learning summary JSON
  const summaryJson = exportLearningSummaryJson({
    memory: { profile: { learnerName: 'PrivateUserName' }, sessions: [s1] },
  });
  assert.match(summaryJson, /personal_learning_summary/);
  assert.doesNotMatch(summaryJson, /Sample transcript text/);
  assert.doesNotMatch(summaryJson, /PrivateUserName/);

  // HAI Research export must block when studyConsent=false
  const deniedResearch = exportPhaseE6ResearchDatasetJson({
    memory: { studyConsent: false, participantId: 'P-ANON', profile: { learnerName: 'PrivateUserName' }, sessions: [s1] },
  });
  assert.equal(deniedResearch.allowed, false);

  const allowedResearch = exportPhaseE6ResearchDatasetJson({
    memory: { studyConsent: true, participantId: 'P-ANON', profile: { learnerName: 'PrivateUserName', nativeLanguage: 'Telugu' }, sessions: [s1] },
  });
  assert.equal(allowedResearch.allowed, true);
  assert.doesNotMatch(allowedResearch.json, /PrivateUserName/);
  assert.doesNotMatch(allowedResearch.json, /Sample transcript text/);
  const parsedResearch = JSON.parse(allowedResearch.json);
  assert.equal(parsedResearch.participantId, 'P-ANON');
  assert.equal(parsedResearch.methodologyVersion, ANALYTICS_REPORT_METHODOLOGY_VERSION);
});

test('Backend /api/analytics/summary enforces auth isolation and handles unmigrated DB columns safely', async () => {
  const sAlice = makeVoiceSession({ id: 'alice-s1', startedAt: '2026-11-28T09:00:00.000Z' });
  const mockAuth = {
    env: { authConfigured: true, googleOAuthConfigured: false, adminConfigured: false, guestMaxSessionsPerHour: 10, guestMaxSessionSeconds: 300 },
    verifyToken: async (token) => {
      if (token === 'token-alice') return { user: { id: 'alice' }, userClient: {} };
      if (token === 'token-bob') return { user: { id: 'bob' }, userClient: {} };
      throw new AuthError(401, 'AUTH_REQUIRED', 'Authentication required');
    },
    getUnifiedAnalyticsSummary: async (_client, userId, dateRange) => {
      const sessions = userId === 'alice' ? [sAlice] : [];
      return {
        cloudReady: true,
        summary: aggregateLearnerProgress({
          memory: { profile: {}, sessions },
          dateRange,
        }),
      };
    },
  };

  const { server, port } = await createAppServer({ host: '127.0.0.1', port: 0, authHelper: mockAuth });
  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    const unauth = await fetch(`${baseUrl}/api/analytics/summary`);
    assert.equal(unauth.status, 401);

    const aliceRes = await fetch(`${baseUrl}/api/analytics/summary?preset=all`, {
      headers: { Authorization: 'Bearer token-alice' },
    });
    const aliceJson = await aliceRes.json();
    assert.equal(aliceRes.status, 200);
    assert.equal(aliceJson.summary.overview.totalCompletedConversations, 1);

    const bobRes = await fetch(`${baseUrl}/api/analytics/summary?preset=all`, {
      headers: { Authorization: 'Bearer token-bob' },
    });
    const bobJson = await bobRes.json();
    assert.equal(bobJson.summary.overview.totalCompletedConversations, 0);
  } finally {
    await new Promise((r) => server.close(r));
  }

  // Missing study_consent fallback check
  const legacyClient = {
    from() {
      return {
        upsert(row) {
          if ('study_consent' in row) {
            return Promise.resolve({ error: { code: '42703', message: 'column study_consent does not exist' } });
          }
          return Promise.resolve({ error: null });
        },
      };
    },
  };
  const helper = createSupabaseAuthHelper({ url: 'https://x.supabase.co', anonKey: 'anon' });
  const saved = await helper.upsertProfile(legacyClient, 'u-1', {
    profile: { learnerName: 'Kiran' },
    onboardingCompleted: true,
    transcriptConsent: true,
    studyConsent: true,
  });
  assert.equal(saved.studyConsent, true);
});
