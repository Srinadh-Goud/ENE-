import { buildAdaptiveRecommendations, getRoleplayScenarioById } from './roleplayAndAdaptive.mjs';
import { getEffectiveVocabularyStatus, normalizeMistakeConcept } from './learningMemory.mjs';

export const ANALYTICS_REPORT_METHODOLOGY_VERSION = 'e6.v1';

export const DATE_RANGE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'last7', label: 'Last 7 Days' },
  { id: 'last30', label: 'Last 30 Days' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom Range' },
];

export const METRIC_DEFINITIONS = [
  {
    key: 'totalSpeakingDurationSeconds',
    label: 'Total Learner Speaking Duration',
    unit: 'seconds',
    formula: 'Sum of valid learnerSpeakingSeconds across voice/video/multimodal sessions with E1 audio capture.',
    caveat: 'Excludes text-only calls, tutor playback, muted segments, and disconnects.',
  },
  {
    key: 'weightedSpeakingRateWpm',
    label: 'Weighted Speaking Rate',
    unit: 'words/minute (WPM)',
    formula: '(Sum of valid learnerWordCount) / (Sum of corresponding learnerSpeakingSeconds / 60)',
    caveat: 'Computed only where speakingRateReliable is true (English/Romanized transcripts >= 10s speaking). Faster WPM does not mean better English.',
  },
  {
    key: 'weightedAveragePauseDurationSeconds',
    label: 'Weighted Average Pause Duration',
    unit: 'seconds',
    formula: 'Sum(totalPauseDurationSeconds) / Sum(meaningfulPauseCount)',
    caveat: 'Meaningful pauses reflect silent gaps >= 400ms during unmuted active listening.',
  },
  {
    key: 'weightedPauseFrequencyPerMinute',
    label: 'Pause Frequency',
    unit: 'pauses/speaking minute',
    formula: 'Sum(meaningfulPauseCount) / (Sum(learnerSpeakingSeconds for pause-tracked sessions) / 60)',
    caveat: 'Natural pauses often reflect thoughtful planning rather than difficulty.',
  },
  {
    key: 'weightedPitchMeanHz',
    label: 'Mean Fundamental Frequency (F0)',
    unit: 'Hz',
    formula: 'Mean of pitchMeanHz weighted across sessions with sufficient/limited voiced frames.',
    caveat: 'Acoustic intonation summary only; never used to infer emotion, confidence, or intelligence.',
  },
  {
    key: 'grammarErrorsPer100Words',
    label: 'Normalized Grammar Observations',
    unit: 'observations per 100 learner words',
    formula: '(Confirmed grammar_error count / Total finalized learner words across analyzed sessions) * 100',
    caveat: 'Normalized by learner word count so short and long conversations are not compared naively.',
  },
];

function parseDateValue(val) {
  if (!val) return null;
  const ms = val instanceof Date ? val.getTime() : Date.parse(String(val));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Resolve concrete local-timezone [startMs, endMs] window for date filtering.
 */
export function resolveDateRangeBounds(
  dateRange = { preset: 'all' },
  nowDate = new Date()
) {
  const preset = ['today', 'last7', 'last30', 'all', 'custom'].includes(dateRange?.preset)
    ? dateRange.preset
    : 'all';

  if (preset === 'all') {
    return { preset: 'all', startMs: null, endMs: null, startIso: null, endIso: null };
  }

  const endLocal = new Date(nowDate);
  endLocal.setHours(23, 59, 59, 999);

  if (preset === 'today') {
    const startLocal = new Date(nowDate);
    startLocal.setHours(0, 0, 0, 0);
    return {
      preset,
      startMs: startLocal.getTime(),
      endMs: endLocal.getTime(),
      startIso: startLocal.toISOString(),
      endIso: endLocal.toISOString(),
    };
  }

  if (preset === 'last7') {
    const startLocal = new Date(nowDate);
    startLocal.setDate(startLocal.getDate() - 6);
    startLocal.setHours(0, 0, 0, 0);
    return {
      preset,
      startMs: startLocal.getTime(),
      endMs: endLocal.getTime(),
      startIso: startLocal.toISOString(),
      endIso: endLocal.toISOString(),
    };
  }

  if (preset === 'last30') {
    const startLocal = new Date(nowDate);
    startLocal.setDate(startLocal.getDate() - 29);
    startLocal.setHours(0, 0, 0, 0);
    return {
      preset,
      startMs: startLocal.getTime(),
      endMs: endLocal.getTime(),
      startIso: startLocal.toISOString(),
      endIso: endLocal.toISOString(),
    };
  }

  // Custom date range parsed as local calendar YYYY-MM-DD bounds
  let startMs = null;
  let endMs = null;
  if (typeof dateRange?.customStart === 'string' && dateRange.customStart.trim()) {
    const parts = dateRange.customStart.trim().split('-').map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      startMs = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
    }
  }
  if (typeof dateRange?.customEnd === 'string' && dateRange.customEnd.trim()) {
    const parts = dateRange.customEnd.trim().split('-').map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      endMs = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999).getTime();
    }
  }

  return {
    preset: 'custom',
    startMs,
    endMs,
    startIso: startMs !== null ? new Date(startMs).toISOString() : null,
    endIso: endMs !== null ? new Date(endMs).toISOString() : null,
  };
}

export function isTimestampInBounds(timestampVal, bounds) {
  if (!bounds || (bounds.startMs === null && bounds.endMs === null)) return true;
  const ms = parseDateValue(timestampVal);
  if (ms === null) return false;
  if (bounds.startMs !== null && ms < bounds.startMs) return false;
  if (bounds.endMs !== null && ms > bounds.endMs) return false;
  return true;
}

export function deduplicateRecordsById(records = []) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(records) ? records : []) {
    if (!item || typeof item !== 'object') continue;
    const key = item.id ? String(item.id) : null;
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(item);
  }
  return out;
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

/**
 * Unified Phase E6 progress aggregator combining Phases E1 through E5 strictly from
 * actual stored records, weighted aggregation formulas, and explicit availability bounds.
 */
export function aggregateLearnerProgress({
  memory = {},
  learningMemory = {},
  practiceMemory = {},
  adaptiveMemory = {},
  dateRange = { preset: 'all' },
  nowDate = new Date(),
} = {}) {
  const nowMs = nowDate.getTime();
  const bounds = resolveDateRangeBounds(dateRange, nowDate);
  const profile = memory?.profile || {};

  // Deduplicate source lists to prevent double counting
  const allSessions = deduplicateRecordsById(memory?.sessions || []).sort(
    (a, b) => (parseDateValue(b.startedAt) || 0) - (parseDateValue(a.startedAt) || 0)
  );
  const sessions = allSessions.filter((s) => isTimestampInBounds(s.startedAt, bounds));

  const allVocab = Array.isArray(learningMemory?.vocabulary) ? learningMemory.vocabulary : [];
  const vocabInRange = allVocab.filter((v) => isTimestampInBounds(v.dateAdded, bounds));
  const allAttempts = Array.isArray(learningMemory?.exerciseAttempts)
    ? learningMemory.exerciseAttempts
    : [];
  const grammarAttemptsInRange = allAttempts.filter((a) => isTimestampInBounds(a.attemptedAt, bounds));
  const allMistakes = Array.isArray(learningMemory?.mistakes) ? learningMemory.mistakes : [];
  const mistakesInRange = allMistakes.filter((m) =>
    isTimestampInBounds(m.lastObservedAt || m.firstObservedAt, bounds)
  );

  const allBridge = deduplicateRecordsById(practiceMemory?.bridgeHistory || []);
  const bridgeInRange = allBridge.filter((b) => isTimestampInBounds(b.practicedAt, bounds));
  const allPron = deduplicateRecordsById(practiceMemory?.pronunciationHistory || []);
  const pronInRange = allPron.filter((p) => isTimestampInBounds(p.practicedAt, bounds));
  const recognitionMismatches = Array.isArray(practiceMemory?.recognitionMismatches)
    ? practiceMemory.recognitionMismatches
    : [];

  const allRoleplays = deduplicateRecordsById(adaptiveMemory?.roleplaySessions || []);
  const roleplaysInRange = allRoleplays.filter((r) => isTimestampInBounds(r.completedAt, bounds));
  const completedPathwayActivitiesCount = Array.isArray(adaptiveMemory?.completedActivityIds)
    ? adaptiveMemory.completedActivityIds.length
    : 0;

  // --- 1. Main Overview Totals ---
  const totalCompletedConversations = sessions.length;
  const totalConversationDurationSeconds = sessions.reduce(
    (acc, s) => acc + Math.max(0, Number(s.durationSeconds) || 0),
    0
  );

  // --- 2. Speaking Analytics Weighted Aggregation (Phase E1) ---
  let speakingDurationSessionsCount = 0;
  let totalLearnerSpeakingSeconds = 0;

  let wpmSessionsCount = 0;
  let wpmWordsSum = 0;
  let wpmSpeakingSecondsSum = 0;

  let pauseSessionsCount = 0;
  let totalPauseDurationSum = 0;
  let totalPauseCountSum = 0;
  let pauseSpeakingSecondsSum = 0;

  let pitchSessionsCount = 0;
  let pitchMeanSum = 0;
  let pitchStdDevSum = 0;

  let latencySamplesSum = 0;
  let latencySamplesCount = 0;
  let latencySessionsCount = 0;

  let totalLearnerTurns = 0;
  let totalTutorTurns = 0;
  let totalDefiniteFillers = 0;
  let fillerSessionsCount = 0;

  const modalityCounts = { voice: 0, video: 0, text: 0, multimodal: 0 };
  const speakingSeries = [];

  for (const sess of [...sessions].reverse()) {
    const a = sess.analytics;
    const mode = a?.interactionMode || 'voice';
    if (mode in modalityCounts) modalityCounts[mode] += 1;

    if (!a) {
      speakingSeries.push({
        sessionId: sess.id,
        dateLabel: new Date(sess.startedAt).toLocaleDateString(),
        startedAt: sess.startedAt,
        modality: 'unknown',
        scenarioLabel: sess.roleplayContext?.scenarioTitle || sess.feedback?.scenarioLabel || 'Conversation',
        durationSeconds: sess.durationSeconds,
        learnerSpeakingSeconds: null,
        speakingRateWpm: null,
        pauseFrequencyPerMinute: null,
        averagePauseDurationSeconds: null,
        pitchMeanHz: null,
        pitchStdDevHz: null,
        learnerTurns: null,
        definiteFillerCount: null,
        tutorLatencyAvgMs: null,
      });
      continue;
    }

    const spk = a.speechMeasurements?.learnerSpeakingSeconds;
    const isAcousticMode = a.interactionMode !== 'text';
    if (isAcousticMode && typeof spk === 'number' && Number.isFinite(spk) && spk > 0) {
      speakingDurationSessionsCount += 1;
      totalLearnerSpeakingSeconds += spk;
    }

    if (
      isAcousticMode &&
      a.transcriptMeasurements?.speakingRateReliable === true &&
      typeof a.transcriptMeasurements?.learnerWordCount === 'number' &&
      typeof spk === 'number' &&
      spk > 0
    ) {
      wpmSessionsCount += 1;
      wpmWordsSum += a.transcriptMeasurements.learnerWordCount;
      wpmSpeakingSecondsSum += spk;
    }

    const pCount = a.speechMeasurements?.meaningfulPauseCount;
    const pDur = a.speechMeasurements?.totalPauseDurationSeconds;
    if (
      isAcousticMode &&
      typeof pCount === 'number' &&
      typeof pDur === 'number' &&
      typeof spk === 'number' &&
      spk > 0
    ) {
      pauseSessionsCount += 1;
      totalPauseCountSum += pCount;
      totalPauseDurationSum += pDur;
      pauseSpeakingSecondsSum += spk;
    }

    const pMean = a.audioMeasurements?.pitchMeanHz;
    const pStd = a.audioMeasurements?.pitchStdDevHz;
    if (
      isAcousticMode &&
      typeof pMean === 'number' &&
      a.audioMeasurements?.pitchQuality !== 'insufficient' &&
      a.audioMeasurements?.pitchQuality !== 'not_applicable'
    ) {
      pitchSessionsCount += 1;
      pitchMeanSum += pMean;
      if (typeof pStd === 'number') pitchStdDevSum += pStd;
    }

    const latSamples = a.speechMeasurements?.tutorResponseLatencySamplesMs;
    if (Array.isArray(latSamples) && latSamples.length > 0) {
      latencySessionsCount += 1;
      for (const ms of latSamples) {
        if (typeof ms === 'number' && Number.isFinite(ms)) {
          latencySamplesSum += ms;
          latencySamplesCount += 1;
        }
      }
    } else if (typeof a.speechMeasurements?.tutorResponseLatencyAvgMs === 'number') {
      latencySessionsCount += 1;
      latencySamplesSum += a.speechMeasurements.tutorResponseLatencyAvgMs;
      latencySamplesCount += 1;
    }

    totalLearnerTurns += a.speechMeasurements?.learnerTurns || 0;
    totalTutorTurns += a.speechMeasurements?.tutorTurns || 0;
    if (typeof a.transcriptMeasurements?.definiteFillerCount === 'number') {
      fillerSessionsCount += 1;
      totalDefiniteFillers += a.transcriptMeasurements.definiteFillerCount;
    }

    speakingSeries.push({
      sessionId: sess.id,
      dateLabel: new Date(sess.startedAt).toLocaleDateString(),
      startedAt: sess.startedAt,
      modality: a.interactionMode,
      scenarioLabel: sess.roleplayContext?.scenarioTitle || sess.feedback?.scenarioLabel || 'Conversation',
      durationSeconds: sess.durationSeconds,
      learnerSpeakingSeconds: isAcousticMode && typeof spk === 'number' ? round1(spk) : null,
      speakingRateWpm:
        isAcousticMode && a.transcriptMeasurements?.speakingRateReliable
          ? a.transcriptMeasurements.speakingRateWpm
          : null,
      pauseFrequencyPerMinute: a.speechMeasurements?.pauseFrequencyPerSpeakingMinute ?? null,
      averagePauseDurationSeconds: a.speechMeasurements?.averagePauseDurationSeconds ?? null,
      pitchMeanHz: pMean ?? null,
      pitchStdDevHz: pStd ?? null,
      learnerTurns: a.speechMeasurements?.learnerTurns ?? null,
      definiteFillerCount: a.transcriptMeasurements?.definiteFillerCount ?? null,
      tutorLatencyAvgMs: a.speechMeasurements?.tutorResponseLatencyAvgMs ?? null,
    });
  }

  const weightedSpeakingRateWpm =
    wpmSpeakingSecondsSum > 0 ? round1(wpmWordsSum / (wpmSpeakingSecondsSum / 60)) : null;
  const weightedAvgPauseDurationSeconds =
    totalPauseCountSum > 0 ? round2(totalPauseDurationSum / totalPauseCountSum) : null;
  const weightedPauseFrequencyPerMinute =
    pauseSpeakingSecondsSum > 0
      ? round2(totalPauseCountSum / (pauseSpeakingSecondsSum / 60))
      : null;
  const weightedPitchMeanHz = pitchSessionsCount > 0 ? round1(pitchMeanSum / pitchSessionsCount) : null;
  const weightedPitchStdDevHz = pitchSessionsCount > 0 ? round1(pitchStdDevSum / pitchSessionsCount) : null;
  const weightedTutorLatencyMs =
    latencySamplesCount > 0 ? Math.round(latencySamplesSum / latencySamplesCount) : null;

  const comparabilityWarnings = [];
  const activeModalities = Object.entries(modalityCounts).filter(([, c]) => c > 0);
  if (activeModalities.length > 1) {
    comparabilityWarnings.push(
      'This date range spans multiple interaction modalities (e.g., text vs voice/video). Acoustic metrics only aggregate comparable audio-enabled sessions.'
    );
  }
  if (speakingDurationSessionsCount < 2 && totalCompletedConversations > 0) {
    comparabilityWarnings.push(
      'Fewer than 2 audio-measured sessions in range: longitudinal speaking trend comparison is not yet reliable.'
    );
  }
  if (sessions.some((s) => s.analytics?.transcriptMeasurements?.multilingualOrNonLatinDetected)) {
    comparabilityWarnings.push(
      'One or more sessions included multilingual/non-Latin speech segments; WPM excludes those segments to avoid distorted counts.'
    );
  }

  // --- 3. Grammar Progress (Phases E2 + E3) ---
  const categoryCountMap = new Map();
  let analyzedFeedbackCount = 0;
  let totalConfirmedErrorsInFeedback = 0;
  let totalFeedbackLearnerWords = 0;
  let comparableGrammarSessions = 0;

  for (const sess of sessions) {
    const fb = sess.feedback;
    if (!fb || fb.analysisStatus !== 'completed') continue;
    analyzedFeedbackCount += 1;
    const words = fb.dataQuality?.learnerWordCount || 0;
    const confirmed = (fb.grammarCorrections || []).filter((c) => c.distinction === 'grammar_error');
    if (words >= 30) {
      comparableGrammarSessions += 1;
      totalFeedbackLearnerWords += words;
      totalConfirmedErrorsInFeedback += confirmed.length;
    }
    for (const c of confirmed) {
      const cat = c.category || 'other';
      categoryCountMap.set(cat, (categoryCountMap.get(cat) || 0) + 1);
    }
  }

  // Include Mistake Memory persisted observations if feedback list wasn't cached directly on session
  if (categoryCountMap.size === 0 && mistakesInRange.length > 0) {
    for (const m of mistakesInRange) {
      const cat = m.category || 'other';
      categoryCountMap.set(cat, (categoryCountMap.get(cat) || 0) + m.occurrenceCount);
    }
  }

  const grammarCategoriesBreakdown = Array.from(categoryCountMap.entries())
    .map(([category, count]) => ({
      category,
      topicId: normalizeMistakeConcept(category, {}).topicId,
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const normalizedErrorsPer100Words =
    totalFeedbackLearnerWords >= 30
      ? round2((totalConfirmedErrorsInFeedback / totalFeedbackLearnerWords) * 100)
      : null;

  const correctGrammarAttempts = grammarAttemptsInRange.filter((a) => a.correct).length;
  const incorrectGrammarAttempts = grammarAttemptsInRange.length - correctGrammarAttempts;

  const recurringMistakes = allMistakes
    .filter((m) => m.status === 'recurring' || m.occurrenceCount >= 2)
    .sort((a, b) => b.occurrenceCount - a.occurrenceCount);
  const improvingOrStabilizedMistakes = allMistakes.filter(
    (m) => m.status === 'improving' || m.status === 'stabilized'
  );

  // --- 4. Vocabulary Progress (Phase E3) ---
  let vocabNewCount = 0;
  let vocabLearningCount = 0;
  let vocabDueCount = 0;
  let vocabPracticedCount = 0;
  let totalRevisionAttempts = 0;
  let successfulRevisionAttempts = 0;

  for (const v of allVocab) {
    const eff = getEffectiveVocabularyStatus(v, nowMs);
    if (eff === 'new') vocabNewCount += 1;
    else if (eff === 'learning') vocabLearningCount += 1;
    else if (eff === 'due') vocabDueCount += 1;
    else if (eff === 'practiced') vocabPracticedCount += 1;

    const revs = Array.isArray(v.revisionHistory) ? v.revisionHistory : [];
    for (const r of revs) {
      if (isTimestampInBounds(r.reviewedAt, bounds)) {
        totalRevisionAttempts += 1;
        if (r.outcome === 'easy' || r.outcome === 'difficult') {
          successfulRevisionAttempts += 1;
        }
      }
    }
  }

  const upcomingRevisions = allVocab
    .map((v) => ({
      id: v.id,
      wordOrExpression: v.wordOrExpression,
      effectiveStatus: getEffectiveVocabularyStatus(v, nowMs),
      nextReviewAt: v.nextReviewAt,
    }))
    .sort((a, b) => (parseDateValue(a.nextReviewAt) || 0) - (parseDateValue(b.nextReviewAt) || 0))
    .slice(0, 6);

  // --- 5. Pronunciation & Native Language Bridge (Phase E4) ---
  const pronunciationMatchedCount = pronInRange.filter(
    (p) => p.alignment?.assessmentStatus === 'matched'
  ).length;
  const pronunciationPartialCount = pronInRange.filter(
    (p) => p.alignment?.assessmentStatus === 'partial'
  ).length;
  const pronunciationUncertainCount = pronInRange.filter(
    (p) => p.alignment?.assessmentStatus === 'uncertain_recognition' || p.alignment?.assessmentStatus === 'no_speech'
  ).length;
  const bridgeVoiceCount = bridgeInRange.filter((b) => b.inputModality === 'voice').length;
  const bridgeSemanticMatchCount = bridgeInRange.filter((b) => b.semanticMatch === true).length;

  // --- 6. Roleplay Progress (Phase E5) ---
  const roleplayCategoryMap = new Map();
  let roleplayTotalDurationSeconds = 0;
  for (const rp of roleplaysInRange) {
    const cat = rp.category || 'everyday';
    roleplayCategoryMap.set(cat, (roleplayCategoryMap.get(cat) || 0) + 1);
    roleplayTotalDurationSeconds += Math.max(0, Number(rp.durationSeconds) || 0);
  }
  const roleplayCategories = Array.from(roleplayCategoryMap.entries()).map(([category, count]) => ({
    category,
    count,
  }));

  // --- 7. Unified Recent Learning Timeline ---
  const recentActivities = [
    ...sessions.map((s) => ({
      id: `conv-${s.id}`,
      kind: s.roleplayContext ? 'roleplay' : 'conversation',
      title: s.roleplayContext
        ? `Roleplay: ${s.roleplayContext.scenarioTitle}`
        : `Conversation with ${s.tutorName}`,
      timestamp: s.startedAt,
      detail: `${Math.round(s.durationSeconds)}s · ${s.analytics?.interactionMode || 'voice'}`,
    })),
    ...grammarAttemptsInRange.map((g) => ({
      id: `gram-${g.id}`,
      kind: 'grammar',
      title: `Grammar practice (${g.topicId})`,
      timestamp: g.attemptedAt,
      detail: g.correct ? 'Graded correct' : 'Reviewed explanation',
    })),
    ...pronInRange.map((p) => ({
      id: `pron-${p.id}`,
      kind: 'pronunciation',
      title: `Pronunciation check: "${p.targetText}"`,
      timestamp: p.practicedAt,
      detail: `Recognition status: ${p.alignment?.assessmentStatus || 'checked'}`,
    })),
    ...bridgeInRange.map((b) => ({
      id: `br-${b.id}`,
      kind: 'bridge',
      title: `Native Bridge (${b.sourceLanguage})`,
      timestamp: b.practicedAt,
      detail: b.naturalEnglish,
    })),
  ]
    .sort((a, b) => (parseDateValue(b.timestamp) || 0) - (parseDateValue(a.timestamp) || 0))
    .slice(0, 12);

  const recommendations = buildAdaptiveRecommendations({
    profile,
    sessions: allSessions,
    learningMemory,
    practiceMemory,
    adaptiveMemory,
    nowMs,
  });

  return {
    methodologyVersion: ANALYTICS_REPORT_METHODOLOGY_VERSION,
    generatedAt: nowDate.toISOString(),
    dateRange: bounds,
    overview: {
      totalCompletedConversations,
      totalConversationDurationSeconds,
      totalLearnerSpeakingSeconds:
        speakingDurationSessionsCount > 0 ? round1(totalLearnerSpeakingSeconds) : null,
      speakingDurationSessionsCount,
      completedPracticeActivitiesCount:
        grammarAttemptsInRange.length +
        totalRevisionAttempts +
        pronInRange.length +
        bridgeInRange.length +
        completedPathwayActivitiesCount,
      completedPathwayActivitiesCount,
      savedVocabularyCount: allVocab.length,
      addedVocabularyInRangeCount: vocabInRange.length,
      dueVocabularyCount: vocabDueCount,
      grammarObservationsCount: grammarCategoriesBreakdown.reduce((acc, g) => acc + g.count, 0),
      completedGrammarExercisesCount: grammarAttemptsInRange.length,
      completedRoleplaySessionsCount: roleplaysInRange.length,
    },
    speakingAnalytics: {
      contributingSessionCount: speakingDurationSessionsCount,
      totalLearnerSpeakingSeconds:
        speakingDurationSessionsCount > 0 ? round1(totalLearnerSpeakingSeconds) : null,
      weightedSpeakingRateWpm,
      validWpmSessionCount: wpmSessionsCount,
      weightedAvgPauseDurationSeconds,
      weightedPauseFrequencyPerMinute,
      validPauseSessionCount: pauseSessionsCount,
      weightedPitchMeanHz,
      weightedPitchStdDevHz,
      validPitchSessionCount: pitchSessionsCount,
      weightedTutorLatencyMs,
      validLatencySessionCount: latencySessionsCount,
      totalLearnerTurns,
      totalTutorTurns,
      totalDefiniteFillers: fillerSessionsCount > 0 ? totalDefiniteFillers : null,
      modalityCounts,
      comparabilityWarnings,
      speakingSeries,
    },
    grammarProgress: {
      analyzedSessionCount: analyzedFeedbackCount,
      comparableSessionCount: comparableGrammarSessions,
      totalConfirmedErrorsInRange: totalConfirmedErrorsInFeedback,
      totalFeedbackLearnerWords,
      normalizedErrorsPer100Words,
      categories: grammarCategoriesBreakdown,
      recurringDifficulties: recurringMistakes.slice(0, 6),
      improvingOrStabilizedCount: improvingOrStabilizedMistakes.length,
      completedExercisesCount: grammarAttemptsInRange.length,
      correctExercisesCount: correctGrammarAttempts,
      incorrectExercisesCount: incorrectGrammarAttempts,
      insufficientComparisonData: comparableGrammarSessions < 2,
    },
    vocabularyProgress: {
      totalSaved: allVocab.length,
      newCount: vocabNewCount,
      learningCount: vocabLearningCount,
      dueCount: vocabDueCount,
      practicedCount: vocabPracticedCount,
      completedRevisionsInRange: totalRevisionAttempts,
      successfulRevisionsInRange: successfulRevisionAttempts,
      upcomingRevisions,
    },
    practiceHistory: {
      pronunciationAttemptCount: pronInRange.length,
      pronunciationMatchedCount,
      pronunciationPartialCount,
      pronunciationUncertainCount,
      repeatedMismatches: recognitionMismatches.slice(0, 10),
      recentPronunciationAttempts: pronInRange.slice(0, 10),
      bridgeActivityCount: bridgeInRange.length,
      bridgeVoiceCount,
      bridgeSemanticMatchCount,
      recentBridgeRecords: bridgeInRange.slice(0, 10),
    },
    roleplayProgress: {
      completedCount: roleplaysInRange.length,
      totalDurationSeconds: roleplayTotalDurationSeconds,
      categories: roleplayCategories,
      sessions: roleplaysInRange,
    },
    recentActivities,
    recommendations,
    metricDefinitions: METRIC_DEFINITIONS,
  };
}

/**
 * Build a unified, consent-aware Single-Session Report reusing Phase E1 + E2 without new AI calls.
 */
export function buildSessionReport({
  session,
  profile = {},
  customScenarios = [],
  consent = {
    transcriptConsent: true,
    analyticsConsent: true,
    feedbackConsent: true,
  },
} = {}) {
  if (!session) return null;

  const scenario = session.roleplayContext?.scenarioId
    ? getRoleplayScenarioById(session.roleplayContext.scenarioId, customScenarios)
    : null;

  const fb = consent.feedbackConsent !== false ? session.feedback ?? null : null;
  const analytics = consent.analyticsConsent !== false ? session.analytics ?? null : null;

  const recommendedActions = [];
  if (fb?.recommendedExercises?.length) {
    for (const ex of fb.recommendedExercises.slice(0, 3)) {
      recommendedActions.push({
        label: ex.title,
        detail: ex.instruction,
        route: ex.targetArea?.toLowerCase().includes('vocab') ? 'vocabulary' : 'grammar',
      });
    }
  }
  if (fb?.grammarCorrections?.length) {
    const firstCat = fb.grammarCorrections.find((g) => g.distinction === 'grammar_error')?.category;
    if (firstCat) {
      recommendedActions.push({
        label: 'Practice Grammar Topic',
        detail: `Reinforce ${firstCat.replace(/_/g, ' ')} observed in this conversation.`,
        route: 'grammar',
        topicId: normalizeMistakeConcept(firstCat, {}).topicId,
      });
    }
  }
  if (fb?.vocabularyRecommendations?.length) {
    recommendedActions.push({
      label: 'Review Vocabulary Suggestions',
      detail: `${fb.vocabularyRecommendations.length} expression(s) highlighted in this session.`,
      route: 'vocabulary',
    });
  }

  return {
    methodologyVersion: ANALYTICS_REPORT_METHODOLOGY_VERSION,
    generatedAt: new Date().toISOString(),
    overview: {
      sessionId: session.id,
      tutorName: session.tutorName,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      durationSeconds: session.durationSeconds,
      interactionMode: analytics?.interactionMode || 'unknown',
      scenarioTitle:
        session.roleplayContext?.scenarioTitle || fb?.scenarioLabel || 'General Conversation',
      roleplayDifficulty: session.roleplayContext?.difficulty || null,
      roleplayObjectives:
        session.roleplayContext?.objectives || scenario?.objectives || [],
      status: session.status,
    },
    measuredSpeechAnalytics: analytics,
    educationalObservations: fb,
    transcriptAvailable: consent.transcriptConsent !== false && Array.isArray(session.transcripts) && session.transcripts.length > 0,
    recommendedActions,
    dataQualityNotes: [
      ...(analytics?.dataQuality?.notes || []),
      ...(fb?.dataQuality?.notes || []),
    ],
    privacyNotice: {
      transcriptConsent: consent.transcriptConsent !== false,
      analyticsConsent: consent.analyticsConsent !== false,
      feedbackConsent: consent.feedbackConsent !== false,
      learnerNativeLanguage: profile?.nativeLanguage || 'English',
    },
  };
}

function csvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * RFC-4180 numeric CSV export for measured session analytics (excludes PII and raw transcripts).
 */
export function exportSummaryCsv({
  memory = {},
  dateRange = { preset: 'all' },
  nowDate = new Date(),
} = {}) {
  const bounds = resolveDateRangeBounds(dateRange, nowDate);
  const sessions = deduplicateRecordsById(memory?.sessions || []).filter((s) =>
    isTimestampInBounds(s.startedAt, bounds)
  );

  const headers = [
    'sessionId',
    'startedAt',
    'tutorId',
    'modality',
    'scenarioLabel',
    'durationSeconds',
    'learnerSpeakingSeconds',
    'learnerTurns',
    'learnerWordCount',
    'speakingRateWpm',
    'speakingRateReliable',
    'meaningfulPauseCount',
    'totalPauseDurationSeconds',
    'averagePauseDurationSeconds',
    'pitchMeanHz',
    'pitchStdDevHz',
    'pitchQuality',
    'tutorLatencyAvgMs',
    'confirmedGrammarErrors',
  ];

  const rows = [headers.join(',')];
  for (const s of sessions) {
    const a = s.analytics;
    const confirmedErrs =
      s.feedback?.analysisStatus === 'completed'
        ? (s.feedback.grammarCorrections || []).filter((g) => g.distinction === 'grammar_error').length
        : '';

    const line = [
      s.id,
      s.startedAt,
      s.tutorId,
      a?.interactionMode ?? 'unknown',
      s.roleplayContext?.scenarioTitle || s.feedback?.scenarioLabel || 'General',
      s.durationSeconds,
      a?.speechMeasurements?.learnerSpeakingSeconds ?? '',
      a?.speechMeasurements?.learnerTurns ?? '',
      a?.transcriptMeasurements?.learnerWordCount ?? '',
      a?.transcriptMeasurements?.speakingRateReliable ? a.transcriptMeasurements.speakingRateWpm ?? '' : '',
      a ? String(Boolean(a.transcriptMeasurements?.speakingRateReliable)) : '',
      a?.speechMeasurements?.meaningfulPauseCount ?? '',
      a?.speechMeasurements?.totalPauseDurationSeconds ?? '',
      a?.speechMeasurements?.averagePauseDurationSeconds ?? '',
      a?.audioMeasurements?.pitchMeanHz ?? '',
      a?.audioMeasurements?.pitchStdDevHz ?? '',
      a?.audioMeasurements?.pitchQuality ?? '',
      a?.speechMeasurements?.tutorResponseLatencyAvgMs ?? '',
      confirmedErrs,
    ].map(csvCell);

    rows.push(line.join(','));
  }

  return rows.join('\n');
}

/**
 * Date-range personal learning summary JSON export (excludes raw transcripts by default).
 */
export function exportLearningSummaryJson({
  memory = {},
  learningMemory = {},
  practiceMemory = {},
  adaptiveMemory = {},
  dateRange = { preset: 'all' },
  nowDate = new Date(),
} = {}) {
  const aggregated = aggregateLearnerProgress({
    memory,
    learningMemory,
    practiceMemory,
    adaptiveMemory,
    dateRange,
    nowDate,
  });

  return JSON.stringify(
    {
      exportType: 'personal_learning_summary',
      methodologyVersion: ANALYTICS_REPORT_METHODOLOGY_VERSION,
      generatedAt: aggregated.generatedAt,
      dateRange: aggregated.dateRange,
      metricDefinitions: aggregated.metricDefinitions,
      overview: aggregated.overview,
      speakingAnalytics: aggregated.speakingAnalytics,
      grammarProgress: aggregated.grammarProgress,
      vocabularyProgress: aggregated.vocabularyProgress,
      roleplayProgress: {
        completedCount: aggregated.roleplayProgress.completedCount,
        totalDurationSeconds: aggregated.roleplayProgress.totalDurationSeconds,
        categories: aggregated.roleplayProgress.categories,
      },
      dataQualityLimitations: [
        'Speech analytics exclude text-only calls, muted microphone segments, and tutor playback.',
        'Speaking rate omits short (<10s) and multilingual/non-Latin segments where automated rate is unreliable.',
        'Pronunciation feedback reflects recognition-based word alignment rather than phoneme-level phonetic scoring.',
        'Raw conversation transcripts are excluded from summary exports by default.',
      ],
    },
    null,
    2
  );
}

/**
 * Consent-gated pseudonymous HAI Research Dataset Export preparation for Phase E7.
 * Strictly refuses export unless memory.studyConsent === true.
 */
export function exportPhaseE6ResearchDatasetJson({
  memory = {},
  learningMemory = {},
  practiceMemory = {},
  adaptiveMemory = {},
  dateRange = { preset: 'all' },
  nowDate = new Date(),
} = {}) {
  if (!memory?.studyConsent) {
    return {
      allowed: false,
      error:
        'Research participation consent is currently disabled. Enable "Allow anonymized HAI study export" in Settings before exporting research data.',
      json: null,
    };
  }

  const aggregated = aggregateLearnerProgress({
    memory,
    learningMemory,
    practiceMemory,
    adaptiveMemory,
    dateRange,
    nowDate,
  });

  const bounds = aggregated.dateRange;
  const filteredSessions = deduplicateRecordsById(memory?.sessions || []).filter((s) =>
    isTimestampInBounds(s.startedAt, bounds)
  );

  const payload = {
    exportType: 'hai_research_dataset_preparation',
    studySchemaVersion: 4,
    methodologyVersion: ANALYTICS_REPORT_METHODOLOGY_VERSION,
    generatedAt: aggregated.generatedAt,
    participantId: memory.participantId,
    studyConsent: true,
    dateRange: bounds,
    learnerProfileNonIdentifying: {
      nativeLanguage: memory?.profile?.nativeLanguage || 'Unknown',
      englishLevel: memory?.profile?.englishLevel || 'Intermediate',
      correctionMode: memory?.profile?.correctionMode || 'balanced',
      bilingualMode: memory?.profile?.bilingualMode || 'balanced_bilingual',
      preferredTutorId: memory?.profile?.tutorId || 'maya',
    },
    activitiesSummary: {
      completedGrammarExercises: aggregated.overview.completedGrammarExercisesCount,
      completedVocabularyRevisions: aggregated.vocabularyProgress.completedRevisionsInRange,
      completedPronunciationChecks: aggregated.practiceHistory.pronunciationAttemptCount,
      completedBridgeActivities: aggregated.practiceHistory.bridgeActivityCount,
      completedRoleplays: aggregated.roleplayProgress.completedCount,
      completedPathwayActivities: aggregated.overview.completedPathwayActivitiesCount,
    },
    sessions: filteredSessions.map((s) => ({
      sessionId: s.id,
      startedAt: s.startedAt,
      durationSeconds: s.durationSeconds,
      interactionModality: s.analytics?.interactionMode ?? null,
      speakingDurationSeconds: s.analytics?.speechMeasurements?.learnerSpeakingSeconds ?? null,
      speakingRateWpm: s.analytics?.transcriptMeasurements?.speakingRateReliable
        ? s.analytics.transcriptMeasurements.speakingRateWpm
        : null,
      meaningfulPauseCount: s.analytics?.speechMeasurements?.meaningfulPauseCount ?? null,
      totalPauseDurationSeconds: s.analytics?.speechMeasurements?.totalPauseDurationSeconds ?? null,
      vocalVariationStdDevHz: s.analytics?.audioMeasurements?.pitchStdDevHz ?? null,
      pitchMeanHz: s.analytics?.audioMeasurements?.pitchMeanHz ?? null,
      feedbackAvailable: Boolean(s.feedback && s.feedback.analysisStatus === 'completed'),
      contentEvaluationObservations:
        s.feedback?.analysisStatus === 'completed'
          ? (s.feedback.contentObservations || []).map((c) => ({
              observationType: c.observationType,
              factualVerificationStatus: c.factualVerificationStatus,
            }))
          : [],
      grammarCategoryCounts:
        s.feedback?.analysisStatus === 'completed'
          ? (s.feedback.grammarCorrections || [])
              .filter((g) => g.distinction === 'grammar_error')
              .map((g) => g.category)
          : [],
    })),
  };

  return {
    allowed: true,
    error: null,
    json: JSON.stringify(payload, null, 2),
  };
}
