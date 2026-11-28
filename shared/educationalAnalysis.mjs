export const FEEDBACK_SCHEMA_VERSION = 1;

export const GRAMMAR_CATEGORIES = [
  'verb_tense',
  'subject_verb_agreement',
  'articles',
  'prepositions',
  'pronouns',
  'sentence_structure',
  'word_order',
  'singular_plural',
  'word_usage',
  'other',
];

export const NATURAL_IMPROVEMENT_TYPES = [
  'grammatically_correct_awkward',
  'optional_vocabulary',
  'formal_alternative',
  'informal_alternative',
];

const MAX_TRANSCRIPT_CHARS = 14000;
const CONTROL_TAG_RE = /<\/?[a-z_]+>/gi;

export function inferScenarioLabel(profile = {}) {
  const goal = String(profile.learningGoal || '').toLowerCase();
  if (goal.includes('interview')) return 'Interview practice';
  if (goal.includes('story')) return 'Storytelling';
  if (goal.includes('roleplay')) return 'Roleplay';
  if (goal.includes('college') || goal.includes('presentation') || goal.includes('explain')) {
    return 'Concept explanation & discussion';
  }
  return 'Everyday conversation';
}

export function sanitizeTranscriptTextForPrompt(text) {
  return String(text || '')
    .replace(CONTROL_TAG_RE, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

/**
 * Deduplicate transcripts while preserving chronological turns and distinguishing
 * finalized learner vs tutor utterances.
 */
export function prepareConversationForAnalysis(rawTranscripts = []) {
  const seenFinalized = new Set();
  const turns = [];
  let learnerWordCount = 0;
  let learnerTurnCount = 0;
  let tutorTurnCount = 0;

  for (const entry of rawTranscripts) {
    if (!entry || (entry.role !== 'user' && entry.role !== 'tutor')) continue;
    const text = sanitizeTranscriptTextForPrompt(entry.text);
    if (!text) continue;

    const turnId = Number.isFinite(Number(entry.turnId)) ? Number(entry.turnId) : turns.length + 1;
    const finalized = entry.finalized !== false;
    const key = `${entry.role}:${turnId}`;
    if (finalized && seenFinalized.has(key)) {
      continue;
    }
    if (finalized) {
      seenFinalized.add(key);
    }

    if (entry.role === 'user') {
      learnerTurnCount += 1;
      learnerWordCount += text.split(/\s+/).filter(Boolean).length;
    } else {
      tutorTurnCount += 1;
    }

    turns.push({
      index: turns.length + 1,
      turnId,
      role: entry.role,
      text,
      finalized,
    });
  }

  // Context-preserving compaction if long transcript exceeds prompt budget
  let truncated = false;
  let promptTurns = turns;
  const serializedLen = (list) => list.reduce((acc, t) => acc + t.text.length + 32, 0);

  if (serializedLen(turns) > MAX_TRANSCRIPT_CHARS && turns.length > 16) {
    truncated = true;
    const head = turns.slice(0, 6);
    const tail = turns.slice(-8);
    const middlePool = turns.slice(6, -8);
    const midSample = middlePool.filter((_, idx) => idx % 2 === 0).slice(0, 6);
    promptTurns = [...head, ...midSample, ...tail];
  }

  return {
    turns,
    promptTurns,
    truncated,
    learnerTurnCount,
    tutorTurnCount,
    learnerWordCount,
  };
}

function normalizeForMatch(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Check whether an AI-cited quote or original learner sentence is grounded in
 * at least one actual learner utterance (prevents fabricated corrections).
 */
export function findMatchingLearnerTurn(candidateQuote, learnerTurns) {
  const needle = normalizeForMatch(candidateQuote);
  if (!needle || needle.length < 3) return null;

  for (const turn of learnerTurns) {
    const hay = normalizeForMatch(turn.text);
    if (!hay) continue;
    if (hay.includes(needle) || needle.includes(hay)) {
      return turn.index;
    }
  }

  // Word-overlap fallback for punctuation/ASR minor variants (>= 75% content token match)
  const needleWords = needle.split(' ').filter((w) => w.length >= 2);
  if (needleWords.length >= 3) {
    for (const turn of learnerTurns) {
      const hayWords = new Set(normalizeForMatch(turn.text).split(' '));
      const matched = needleWords.filter((w) => hayWords.has(w)).length;
      if (matched / needleWords.length >= 0.75) {
        return turn.index;
      }
    }
  }

  return null;
}

export function getModeItemCaps(correctionMode) {
  if (correctionMode === 'conversation_first') {
    return { grammar: 2, alternatives: 2, vocab: 3 };
  }
  if (correctionMode === 'intensive') {
    return { grammar: 7, alternatives: 5, vocab: 6 };
  }
  return { grammar: 4, alternatives: 3, vocab: 4 };
}

function cleanStr(val, maxLen = 500) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Validate and ground raw LLM educational JSON output strictly against actual
 * learner transcripts, correction mode caps, native language settings, and E1 data.
 */
export function buildValidatedFeedbackRecord({
  rawModelOutput,
  preparedTranscript,
  profile,
  sessionId,
  participantId = null,
  learnerIdPresent = false,
  interactionMode = 'voice',
  analytics = null,
  modelName = null,
  scenarioLabel = null,
  consent = {
    transcriptConsent: true,
    analyticsConsent: true,
    feedbackConsent: true,
    studyConsent: false,
  },
}) {
  const correctionMode = ['conversation_first', 'balanced', 'intensive'].includes(profile?.correctionMode)
    ? profile.correctionMode
    : 'balanced';
  const nativeLanguage = cleanStr(profile?.nativeLanguage, 40) || 'English';
  const wantNative = nativeLanguage.toLowerCase() !== 'english';
  const caps = getModeItemCaps(correctionMode);
  const learnerTurns = preparedTranscript.turns.filter((t) => t.role === 'user');
  const allTurns = preparedTranscript.turns;

  const parsed = rawModelOutput && typeof rawModelOutput === 'object' ? rawModelOutput : {};
  const qualityNotes = [];

  if (!analytics) {
    qualityNotes.push(
      'Phase E1 speech measurements were unavailable for this session; analysis reflects transcript evidence only.'
    );
  } else if (analytics.interactionMode === 'text') {
    qualityNotes.push('Text-only session: acoustic metrics are marked not applicable.');
  }
  if (preparedTranscript.truncated) {
    qualityNotes.push('Long conversation was sampled (opening, middle, closing turns) to fit context limits.');
  }

  const conversationSummary =
    cleanStr(parsed.conversationSummary, 600) || null;

  const strengths = Array.isArray(parsed.strengths)
    ? parsed.strengths
        .map((item) => {
          const point = cleanStr(item?.point, 260);
          const quote = cleanStr(item?.evidenceQuote, 260);
          if (!point || !quote) return null;
          const match = findMatchingLearnerTurn(quote, learnerTurns);
          if (match === null) return null;
          return { point, evidenceQuote: quote };
        })
        .filter(Boolean)
        .slice(0, 3)
    : [];

  let prunedUnsupportedGrammar = 0;
  const grammarCorrections = Array.isArray(parsed.grammarCorrections)
    ? parsed.grammarCorrections
        .map((item) => {
          const originalSentence = cleanStr(item?.originalSentence, 350);
          const correctedSentence = cleanStr(item?.correctedSentence, 350);
          const explanationEnglish = cleanStr(item?.explanationEnglish, 380);
          if (!originalSentence || !correctedSentence || !explanationEnglish) return null;
          if (normalizeForMatch(originalSentence) === normalizeForMatch(correctedSentence)) return null;

          const matchedTurn = findMatchingLearnerTurn(originalSentence, learnerTurns);
          if (matchedTurn === null) {
            prunedUnsupportedGrammar += 1;
            return null;
          }

          const category = GRAMMAR_CATEGORIES.includes(item?.category) ? item.category : 'other';
          const distinction =
            item?.distinction === 'optional_improvement' ? 'optional_improvement' : 'grammar_error';
          const explanationNative = wantNative ? cleanStr(item?.explanationNative, 420) || null : null;

          return {
            originalSentence,
            correctedSentence,
            category,
            distinction,
            explanationEnglish,
            explanationNative,
            additionalExample: cleanStr(item?.additionalExample, 300),
            suggestedPractice: cleanStr(item?.suggestedPractice, 260),
            sourceTurnIndex: matchedTurn,
          };
        })
        .filter(Boolean)
        .slice(0, caps.grammar)
    : [];

  if (prunedUnsupportedGrammar > 0) {
    qualityNotes.push(
      `Removed ${prunedUnsupportedGrammar} unverified grammar suggestion(s) not anchored in learner turns.`
    );
  }

  const naturalAlternatives = Array.isArray(parsed.naturalAlternatives)
    ? parsed.naturalAlternatives
        .map((item) => {
          const learnerSentence = cleanStr(item?.learnerSentence, 350);
          const improvedAlternative = cleanStr(item?.improvedAlternative, 350);
          const reason = cleanStr(item?.reason, 320);
          if (!learnerSentence || !improvedAlternative || !reason) return null;
          const matchedTurn = findMatchingLearnerTurn(learnerSentence, learnerTurns);
          if (matchedTurn === null) return null;

          const improvementType = NATURAL_IMPROVEMENT_TYPES.includes(item?.improvementType)
            ? item.improvementType
            : 'grammatically_correct_awkward';

          return {
            learnerSentence,
            improvedAlternative,
            improvementType,
            reason,
            explanationNative: wantNative ? cleanStr(item?.explanationNative, 420) || null : null,
            sourceTurnIndex: matchedTurn,
          };
        })
        .filter(Boolean)
        .slice(0, caps.alternatives)
    : [];

  const vocabularyRecommendations = Array.isArray(parsed.vocabularyRecommendations)
    ? parsed.vocabularyRecommendations
        .map((item) => {
          const wordOrExpression = cleanStr(item?.wordOrExpression, 120);
          const simpleMeaning = cleanStr(item?.simpleMeaning, 260);
          const contextualExample = cleanStr(item?.contextualExample, 300);
          const appropriateUsage = cleanStr(item?.appropriateUsage, 220);
          if (!wordOrExpression || !simpleMeaning || !contextualExample) return null;

          const rawRef = cleanStr(item?.sourceTranscriptRef, 260) || null;
          let sourceType =
            item?.sourceType === 'used_by_learner' ? 'used_by_learner' : 'recommended_upgrade';
          if (sourceType === 'used_by_learner') {
            const checkRef = rawRef || wordOrExpression;
            if (findMatchingLearnerTurn(checkRef, learnerTurns) === null) {
              sourceType = 'recommended_upgrade';
            }
          }

          const proficiencyFit = ['Beginner', 'Intermediate', 'Advanced'].includes(item?.proficiencyFit)
            ? item.proficiencyFit
            : profile?.englishLevel || 'Intermediate';

          return {
            wordOrExpression,
            sourceType,
            proficiencyFit,
            simpleMeaning,
            contextualExample,
            explanationNative: wantNative ? cleanStr(item?.explanationNative, 320) || null : null,
            appropriateUsage: appropriateUsage || 'Everyday conversation',
            sourceTranscriptRef: rawRef && findMatchingLearnerTurn(rawRef, allTurns) !== null ? rawRef : null,
          };
        })
        .filter(Boolean)
        .slice(0, caps.vocab)
    : [];

  const contentObservations = Array.isArray(parsed.contentObservations)
    ? parsed.contentObservations
        .map((item) => {
          const assessment = cleanStr(item?.assessment, 360);
          if (!assessment) return null;
          const observationType = ['everyday_coherence', 'task_criteria', 'factual_not_assessed'].includes(
            item?.observationType
          )
            ? item.observationType
            : 'everyday_coherence';
          const factualVerificationStatus = [
            'verified_from_context',
            'personal_opinion',
            'not_assessed',
          ].includes(item?.factualVerificationStatus)
            ? item.factualVerificationStatus
            : 'not_assessed';
          const quote = cleanStr(item?.evidenceQuote, 260) || null;
          return {
            observationType,
            assessment,
            evidenceQuote: quote && findMatchingLearnerTurn(quote, allTurns) !== null ? quote : null,
            factualVerificationStatus,
          };
        })
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const speechObservations = Array.isArray(parsed.speechObservations)
    ? parsed.speechObservations
        .map((item) => {
          const metricKey = cleanStr(item?.metricKey, 60);
          const measuredSummary = cleanStr(item?.measuredSummary, 220);
          const cautiousGuidance = cleanStr(item?.cautiousGuidance, 320);
          if (!metricKey || !measuredSummary || !cautiousGuidance) return null;
          return {
            metricKey,
            measuredSummary,
            cautiousGuidance,
            reliable: Boolean(analytics) && item?.reliable !== false,
          };
        })
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const improvementPriorities = Array.isArray(parsed.improvementPriorities)
    ? parsed.improvementPriorities.map((p) => cleanStr(p, 220)).filter(Boolean).slice(0, 3)
    : [];

  const recommendedExercises = Array.isArray(parsed.recommendedExercises)
    ? parsed.recommendedExercises
        .map((ex) => {
          const title = cleanStr(ex?.title, 120);
          const instruction = cleanStr(ex?.instruction, 320);
          const targetArea = cleanStr(ex?.targetArea, 80);
          if (!title || !instruction) return null;
          return { title, instruction, targetArea: targetArea || 'Speaking fluency' };
        })
        .filter(Boolean)
        .slice(0, 2)
    : [];

  const hasUsefulContent =
    Boolean(conversationSummary) ||
    strengths.length > 0 ||
    grammarCorrections.length > 0 ||
    naturalAlternatives.length > 0 ||
    vocabularyRecommendations.length > 0;

  if (!hasUsefulContent) {
    return buildUnavailableFeedbackRecord({
      sessionId,
      participantId,
      learnerIdPresent,
      tutorId: profile?.tutorId || 'maya',
      interactionMode: analytics?.interactionMode || interactionMode,
      correctionModeUsed: correctionMode,
      nativeLanguageUsed: nativeLanguage,
      scenarioLabel: inferScenarioLabel(profile),
      analysisModel: modelName,
      status: 'invalid_response',
      reason: 'Model output did not contain grounded educational observations matching the transcript.',
      preparedTranscript,
      analytics,
      consent,
    });
  }

  return {
    feedbackSchemaVersion: FEEDBACK_SCHEMA_VERSION,
    sessionId,
    learnerIdPresent,
    participantId,
    tutorId: cleanStr(profile?.tutorId, 32) || 'maya',
    interactionMode: analytics?.interactionMode || interactionMode,
    analysisTimestamp: new Date().toISOString(),
    analysisModel: modelName,
    analysisStatus: 'completed',
    unavailableReason: null,
    correctionModeUsed: correctionMode,
    nativeLanguageUsed: nativeLanguage,
    scenarioLabel: cleanStr(scenarioLabel, 120) || inferScenarioLabel(profile),
    conversationSummary,
    strengths,
    grammarCorrections,
    naturalAlternatives,
    vocabularyRecommendations,
    contentObservations,
    speechObservations,
    improvementPriorities,
    recommendedExercises,
    dataQuality: {
      finalizedLearnerTurnCount: preparedTranscript.learnerTurnCount,
      finalizedTutorTurnCount: preparedTranscript.tutorTurnCount,
      learnerWordCount: preparedTranscript.learnerWordCount,
      phaseE1Available: Boolean(analytics),
      transcriptTruncatedForContext: preparedTranscript.truncated,
      notes: qualityNotes,
    },
    consent,
    availability: {
      status: 'available',
      summary: conversationSummary ? 'available' : 'unavailable',
      grammar: 'available',
      vocabulary: 'available',
      content: contentObservations.length > 0 ? 'available' : 'insufficient_data',
      speechIntegration: analytics
        ? analytics.interactionMode === 'text'
          ? 'not_applicable'
          : 'available'
        : 'unavailable',
    },
    provenance: {
      measuredSpeechDataKeys: analytics ? Object.keys(analytics.speechMeasurements || {}) : [],
      transcriptObservationCount:
        strengths.length + grammarCorrections.length + naturalAlternatives.length + contentObservations.length,
      aiInterpretationGenerated: true,
      recommendedActionCount: improvementPriorities.length + recommendedExercises.length,
    },
  };
}

export function buildUnavailableFeedbackRecord({
  sessionId,
  participantId = null,
  learnerIdPresent = false,
  tutorId = 'maya',
  interactionMode = 'voice',
  correctionModeUsed = 'balanced',
  nativeLanguageUsed = 'English',
  scenarioLabel = 'Everyday conversation',
  analysisModel = null,
  status = 'unavailable',
  reason = 'Educational analysis could not be generated.',
  preparedTranscript = { learnerTurnCount: 0, tutorTurnCount: 0, learnerWordCount: 0, truncated: false },
  analytics = null,
  consent = {
    transcriptConsent: true,
    analyticsConsent: true,
    feedbackConsent: true,
    studyConsent: false,
  },
}) {
  const isInsufficient = status === 'insufficient_data';
  return {
    feedbackSchemaVersion: FEEDBACK_SCHEMA_VERSION,
    sessionId,
    learnerIdPresent,
    participantId,
    tutorId,
    interactionMode: analytics?.interactionMode || interactionMode,
    analysisTimestamp: new Date().toISOString(),
    analysisModel,
    analysisStatus: status,
    unavailableReason: reason,
    correctionModeUsed,
    nativeLanguageUsed,
    scenarioLabel,
    conversationSummary: null,
    strengths: [],
    grammarCorrections: [],
    naturalAlternatives: [],
    vocabularyRecommendations: [],
    contentObservations: [],
    speechObservations: [],
    improvementPriorities: [],
    recommendedExercises: [],
    dataQuality: {
      finalizedLearnerTurnCount: preparedTranscript.learnerTurnCount ?? 0,
      finalizedTutorTurnCount: preparedTranscript.tutorTurnCount ?? 0,
      learnerWordCount: preparedTranscript.learnerWordCount ?? 0,
      phaseE1Available: Boolean(analytics),
      transcriptTruncatedForContext: Boolean(preparedTranscript.truncated),
      notes: [reason],
    },
    consent,
    availability: {
      status: isInsufficient ? 'insufficient_data' : 'unavailable',
      summary: isInsufficient ? 'insufficient_data' : 'unavailable',
      grammar: isInsufficient ? 'insufficient_data' : 'unavailable',
      vocabulary: isInsufficient ? 'insufficient_data' : 'unavailable',
      content: isInsufficient ? 'insufficient_data' : 'unavailable',
      speechIntegration: analytics
        ? analytics.interactionMode === 'text'
          ? 'not_applicable'
          : 'available'
        : 'unavailable',
    },
    provenance: {
      measuredSpeechDataKeys: analytics ? Object.keys(analytics.speechMeasurements || {}) : [],
      transcriptObservationCount: 0,
      aiInterpretationGenerated: false,
      recommendedActionCount: 0,
    },
  };
}
