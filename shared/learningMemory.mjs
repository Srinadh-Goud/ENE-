export const LEARNING_MEMORY_VERSION = 1;

export const VOCAB_CATEGORIES = ['everyday', 'workplace', 'academic', 'connector', 'manual'];

function shortStableHash(input) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const str = String(input || '');
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.slice(0, 12);
}

function cleanText(val, maxLen = 400) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/<\/?[a-z_]+>/gi, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeVocabKey(wordOrExpression, meaningHint = '') {
  const baseWord = cleanText(wordOrExpression, 120)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const domain = cleanText(meaningHint, 80)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join('_');
  return `${baseWord}::${domain || 'general'}`;
}

export function normalizeMistakeConcept(category, correctionItem = {}) {
  const cat = cleanText(category || 'other', 60) || 'other';
  const orig = cleanText(correctionItem.originalSentence || '', 260).toLowerCase();
  const corr = cleanText(correctionItem.correctedSentence || '', 260).toLowerCase();
  const exp = cleanText(correctionItem.explanationEnglish || '', 260).toLowerCase();
  const combined = `${orig} ${corr} ${exp}`;

  if (cat === 'verb_tense') {
    if (
      /\b(yesterday|last|ago|went|visited|discussed|had|did|past tense|simple past)\b/.test(
        combined
      )
    ) {
      return {
        conceptKey: 'verb_tense::simple_past',
        grammarConcept: 'Simple Past Tense & Past Verbs',
        topicId: 'verb_tense',
      };
    }
    if (/\b(will|going to|tomorrow|next|future)\b/.test(combined)) {
      return {
        conceptKey: 'verb_tense::future_forms',
        grammarConcept: 'Future Time Forms',
        topicId: 'verb_tense',
      };
    }
    return {
      conceptKey: 'verb_tense::present_progressive',
      grammarConcept: 'Verb Tense Consistency',
      topicId: 'verb_tense',
    };
  }

  if (cat === 'prepositions') {
    if (/\b(discuss|tell|ask|enter|reach|married)\b/.test(combined)) {
      return {
        conceptKey: 'prepositions::verb_preposition_patterns',
        grammarConcept: 'Verbs Without Extra Prepositions',
        topicId: 'prepositions',
      };
    }
    if (/\b(in|on|at)\b/.test(combined)) {
      return {
        conceptKey: 'prepositions::time_and_place',
        grammarConcept: 'Time & Place Prepositions (in / on / at)',
        topicId: 'prepositions',
      };
    }
    return {
      conceptKey: 'prepositions::general',
      grammarConcept: 'Preposition Usage',
      topicId: 'prepositions',
    };
  }

  const labels = {
    subject_verb_agreement: 'Subject-Verb Agreement',
    articles: 'Articles (a / an / the)',
    pronouns: 'Pronoun Reference & Case',
    sentence_structure: 'Sentence Structure & Clauses',
    word_order: 'Word Order',
    singular_plural: 'Singular & Plural Forms',
    modal_verbs: 'Modal Verbs (can / could / should / would)',
    question_formation: 'Question Formation',
    word_usage: 'Common Word Usage',
    other: 'Sentence Clarity & Usage',
  };

  const validTopic = labels[cat] ? cat : 'word_usage';
  return {
    conceptKey: `${validTopic}::core`,
    grammarConcept: labels[validTopic] || labels.other,
    topicId: validTopic,
  };
}

export function createInitialLearningMemoryState() {
  return {
    version: LEARNING_MEMORY_VERSION,
    vocabulary: [],
    mistakes: [],
    exerciseAttempts: [],
    processedSessionIds: [],
    dismissedRecommendationIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export function inferVocabCategory(usageText = '') {
  const lower = String(usageText || '').toLowerCase();
  if (/(interview|work|office|meeting|professional|team|manager|client)/.test(lower)) {
    return 'workplace';
  }
  if (/(essay|academic|study|college|research|presentation)/.test(lower)) {
    return 'academic';
  }
  if (/(transition|connector|contrast|because|however|meanwhile)/.test(lower)) {
    return 'connector';
  }
  return 'everyday';
}

export function getEffectiveVocabularyStatus(record, nowMs = Date.now()) {
  if (!record) return 'new';
  if ((record.repetitions ?? 0) === 0 && !record.lastReviewedAt) {
    return 'new';
  }
  const nextDueMs = record.nextReviewAt ? Date.parse(record.nextReviewAt) : NaN;
  if (Number.isFinite(nextDueMs) && nextDueMs <= nowMs) {
    return 'due';
  }
  if (record.learningStatus === 'practiced') {
    return 'practiced';
  }
  return 'learning';
}

/**
 * Transparent SM-2-inspired spaced repetition scheduler driven solely by genuine review outcomes.
 * Never automatically marks a saved word as practiced/mastered without user review.
 */
export function scheduleVocabularyReview(record, outcome, nowMs = Date.now()) {
  const prevEase = Number.isFinite(record.easeFactor) ? record.easeFactor : 2.5;
  const prevInterval = Number.isFinite(record.intervalDays) ? record.intervalDays : 0;
  const prevReps = Number.isFinite(record.repetitions) ? record.repetitions : 0;

  let easeFactor = prevEase;
  let intervalDays = 1;
  let repetitions = prevReps;
  let learningStatus = 'learning';

  if (outcome === 'forgotten') {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, Math.round((prevEase - 0.25) * 100) / 100);
    learningStatus = 'learning';
  } else if (outcome === 'difficult') {
    repetitions = Math.max(1, prevReps);
    intervalDays = prevInterval <= 1 ? 1 : Math.max(2, Math.round(prevInterval * 1.2));
    easeFactor = Math.max(1.3, Math.round((prevEase - 0.1) * 100) / 100);
    learningStatus = 'learning';
  } else {
    // easy
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(2, Math.round(Math.max(1, prevInterval) * prevEase));
    }
    easeFactor = Math.min(2.8, Math.round((prevEase + 0.1) * 100) / 100);
    learningStatus = repetitions >= 2 ? 'practiced' : 'learning';
  }

  const nextReviewAt = new Date(nowMs + intervalDays * 24 * 60 * 60 * 1000).toISOString();
  const reviewedAt = new Date(nowMs).toISOString();
  const history = Array.isArray(record.revisionHistory) ? record.revisionHistory : [];

  return {
    ...record,
    easeFactor,
    intervalDays,
    repetitions,
    learningStatus,
    lastReviewedAt: reviewedAt,
    nextReviewAt,
    revisionHistory: [
      ...history.slice(-19),
      { reviewedAt, outcome, nextIntervalDays: intervalDays },
    ],
  };
}

/**
 * Add or merge a vocabulary record without creating duplicates for the same word + meaning domain,
 * while permitting distinct meanings of the same word as separate records.
 */
export function upsertVocabularyRecord(currentList = [], incoming, nowIso = new Date().toISOString()) {
  const wordOrExpression = cleanText(incoming.wordOrExpression, 120);
  const simpleMeaning = cleanText(incoming.simpleMeaning, 260);
  if (!wordOrExpression || !simpleMeaning) return currentList;

  const meaningKey = normalizeVocabKey(wordOrExpression, simpleMeaning);
  const wordOnlyLower = wordOrExpression.toLowerCase();

  // Check exact meaningKey match OR same word with >= 50% token overlap in meaning
  const incomingTokens = new Set(simpleMeaning.toLowerCase().split(/\s+/).filter((w) => w.length > 2));
  const existingIdx = currentList.findIndex((item) => {
    if (item.meaningKey === meaningKey) return true;
    if (item.wordOrExpression.toLowerCase() !== wordOnlyLower) return false;
    const itemTokens = item.simpleMeaning.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    if (itemTokens.length === 0 || incomingTokens.size === 0) return true;
    const overlap = itemTokens.filter((w) => incomingTokens.has(w)).length;
    return overlap / Math.max(1, Math.min(itemTokens.length, incomingTokens.size)) >= 0.5;
  });

  if (existingIdx !== -1) {
    const existing = currentList[existingIdx];
    const updated = {
      ...existing,
      nativeLanguageMeaning: existing.nativeLanguageMeaning || cleanText(incoming.nativeLanguageMeaning || '', 260) || null,
      naturalExample: existing.naturalExample || cleanText(incoming.naturalExample || '', 280),
      partOfSpeech: existing.partOfSpeech || cleanText(incoming.partOfSpeech || '', 40) || 'expression',
    };
    const next = currentList.slice();
    next[existingIdx] = updated;
    return next;
  }

  const id = incoming.id || `vocab-${shortStableHash(meaningKey)}`;

  const created = {
    id,
    wordOrExpression,
    meaningKey,
    simpleMeaning,
    partOfSpeech: cleanText(incoming.partOfSpeech || '', 40) || 'expression',
    naturalExample: cleanText(incoming.naturalExample || '', 280) || `You can use "${wordOrExpression}" naturally here.`,
    nativeLanguageMeaning: cleanText(incoming.nativeLanguageMeaning || '', 260) || null,
    usageExplanation: cleanText(incoming.usageExplanation || '', 240) || 'Everyday communication',
    category: VOCAB_CATEGORIES.includes(incoming.category)
      ? incoming.category
      : inferVocabCategory(incoming.usageExplanation),
    sourceType: ['used_by_learner', 'recommended_upgrade', 'manual'].includes(incoming.sourceType)
      ? incoming.sourceType
      : 'manual',
    sourceSessionId: incoming.sourceSessionId || null,
    proficiencyFit: incoming.proficiencyFit || 'Intermediate',
    dateAdded: incoming.dateAdded || nowIso,
    learningStatus: 'new',
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lastReviewedAt: null,
    nextReviewAt: nowIso,
    revisionHistory: [],
  };

  return [created, ...currentList].slice(0, 200);
}

export function searchAndFilterVocabulary(
  list = [],
  { query = '', category = 'all', status = 'all', source = 'all' } = {},
  nowMs = Date.now()
) {
  const q = cleanText(query, 80).toLowerCase();
  return list.filter((item) => {
    const effectiveStatus = getEffectiveVocabularyStatus(item, nowMs);
    if (category !== 'all' && item.category !== category) return false;
    if (status !== 'all' && effectiveStatus !== status) return false;
    if (source !== 'all' && item.sourceType !== source) return false;
    if (!q) return true;
    return (
      item.wordOrExpression.toLowerCase().includes(q) ||
      item.simpleMeaning.toLowerCase().includes(q) ||
      (item.nativeLanguageMeaning || '').toLowerCase().includes(q) ||
      item.naturalExample.toLowerCase().includes(q)
    );
  });
}

/**
 * Ingest validated Phase E2 educational feedback into Mistake Memory and Vocabulary Vault
 * strictly once per sessionId and obeying privacy consent rules.
 */
export function ingestPhaseE2FeedbackIntoLearningMemory(
  currentState,
  feedback,
  { educationalMemoryConsent = true, transcriptConsent = true } = {}
) {
  if (!educationalMemoryConsent || !feedback || feedback.analysisStatus !== 'completed') {
    return currentState;
  }

  const sessionId = cleanText(feedback.sessionId, 80);
  if (!sessionId) return currentState;

  const processed = Array.isArray(currentState.processedSessionIds)
    ? currentState.processedSessionIds
    : [];
  if (processed.includes(sessionId)) {
    return currentState;
  }

  const nowIso = feedback.analysisTimestamp || new Date().toISOString();
  let nextMistakes = Array.isArray(currentState.mistakes) ? currentState.mistakes.slice() : [];

  for (const corr of feedback.grammarCorrections || []) {
    // Only record confirmed grammatical errors — never optional stylistic refinements
    if (corr.distinction !== 'grammar_error') continue;

    const { conceptKey, grammarConcept, topicId } = normalizeMistakeConcept(corr.category, corr);
    const idx = nextMistakes.findIndex((m) => m.conceptKey === conceptKey);
    const exampleEntry = transcriptConsent
      ? {
          originalSentence: cleanText(corr.originalSentence, 280),
          correctedSentence: cleanText(corr.correctedSentence, 280),
          explanationEnglish: cleanText(corr.explanationEnglish, 300),
          explanationNative: corr.explanationNative ? cleanText(corr.explanationNative, 300) : null,
          sessionId,
        }
      : null;

    if (idx !== -1) {
      const prev = nextMistakes[idx];
      const nextCount = prev.occurrenceCount + 1;
      const examples = exampleEntry ? [exampleEntry, ...(prev.examples || [])].slice(0, 5) : prev.examples || [];
      const sourceSessionIds = prev.sourceSessionIds.includes(sessionId)
        ? prev.sourceSessionIds
        : [...prev.sourceSessionIds, sessionId].slice(-20);

      nextMistakes[idx] = {
        ...prev,
        occurrenceCount: nextCount,
        lastObservedAt: nowIso,
        sourceSessionIds,
        examples,
        status: nextCount >= 2 ? 'recurring' : 'isolated',
      };
    } else {
      nextMistakes.unshift({
        id: `mistake-${shortStableHash(conceptKey)}`,
        conceptKey,
        category: corr.category || topicId,
        topicId,
        grammarConcept,
        occurrenceCount: 1,
        firstObservedAt: nowIso,
        lastObservedAt: nowIso,
        sourceSessionIds: [sessionId],
        examples: exampleEntry ? [exampleEntry] : [],
        practiceAttempts: 0,
        successfulCorrections: 0,
        status: 'isolated',
      });
    }
  }

  let nextVocab = Array.isArray(currentState.vocabulary) ? currentState.vocabulary.slice() : [];
  for (const v of feedback.vocabularyRecommendations || []) {
    nextVocab = upsertVocabularyRecord(
      nextVocab,
      {
        wordOrExpression: v.wordOrExpression,
        simpleMeaning: v.simpleMeaning,
        naturalExample: v.contextualExample,
        nativeLanguageMeaning: v.explanationNative,
        usageExplanation: v.appropriateUsage,
        sourceType: v.sourceType,
        sourceSessionId: sessionId,
        proficiencyFit: v.proficiencyFit,
        dateAdded: nowIso,
      },
      nowIso
    );
  }

  return {
    ...currentState,
    vocabulary: nextVocab,
    mistakes: nextMistakes.slice(0, 50),
    processedSessionIds: [...processed.slice(-99), sessionId],
    updatedAt: new Date().toISOString(),
  };
}

export function recordGrammarPracticeAttempt(currentState, attempt) {
  const topicId = cleanText(attempt.topicId, 60);
  const nowIso = attempt.attemptedAt || new Date().toISOString();

  const nextMistakes = (currentState.mistakes || []).map((m) => {
    if (m.topicId !== topicId && m.category !== topicId) return m;
    const practiceAttempts = m.practiceAttempts + 1;
    const successfulCorrections = m.successfulCorrections + (attempt.correct ? 1 : 0);
    let status = m.status;
    if (attempt.correct) {
      status = successfulCorrections >= 3 ? 'stabilized' : 'improving';
    }
    return {
      ...m,
      practiceAttempts,
      successfulCorrections,
      status,
    };
  });

  const cleanAttempt = {
    id: attempt.id || `att-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    topicId,
    exerciseType: cleanText(attempt.exerciseType, 40),
    prompt: cleanText(attempt.prompt, 240),
    correct: Boolean(attempt.correct),
    attemptedAt: nowIso,
  };

  return {
    ...currentState,
    mistakes: nextMistakes,
    exerciseAttempts: [cleanAttempt, ...(currentState.exerciseAttempts || [])].slice(0, 60),
    updatedAt: nowIso,
  };
}

/**
 * Build evidence-backed recommendations prioritizing recurring mistakes, due vocab,
 * learner goals, or honest starter options when no history exists.
 */
export function buildLearningRecommendations(
  learningState,
  profile = {},
  nowMs = Date.now()
) {
  const dismissed = new Set(learningState?.dismissedRecommendationIds || []);
  const recs = [];

  const sortedMistakes = [...(learningState?.mistakes || [])].sort((a, b) => {
    if (a.status === 'recurring' && b.status !== 'recurring') return -1;
    if (b.status === 'recurring' && a.status !== 'recurring') return 1;
    return b.occurrenceCount - a.occurrenceCount;
  });

  for (const m of sortedMistakes.slice(0, 2)) {
    const id = `rec-grammar-${m.conceptKey}`;
    if (dismissed.has(id)) continue;
    recs.push({
      id,
      type: 'grammar',
      targetId: m.topicId,
      title: `Practice ${m.grammarConcept}`,
      reason:
        m.occurrenceCount >= 2
          ? `Observed across ${m.sourceSessionIds.length} conversation(s) (${m.occurrenceCount} occurrences).`
          : 'Observed in a recent conversation — quick review can help strengthen this pattern.',
      personalized: true,
      route: 'grammar',
    });
  }

  const dueVocab = (learningState?.vocabulary || []).filter(
    (v) => getEffectiveVocabularyStatus(v, nowMs) === 'due' || getEffectiveVocabularyStatus(v, nowMs) === 'new'
  );
  if (dueVocab.length > 0 && !dismissed.has('rec-vocab-due')) {
    recs.push({
      id: 'rec-vocab-due',
      type: 'vocabulary',
      targetId: dueVocab[0].id,
      title: `Review ${dueVocab.length} saved expression${dueVocab.length === 1 ? '' : 's'}`,
      reason: `Based on your Vocabulary Vault revision schedule (${dueVocab.slice(0, 3).map((d) => d.wordOrExpression).join(', ')}).`,
      personalized: true,
      route: 'vocabulary',
    });
  }

  if (recs.length === 0) {
    const level = profile?.englishLevel || 'Intermediate';
    const starterTopics =
      level === 'Beginner'
        ? [
            { id: 'verb_tense', title: 'Everyday Past & Present Verbs' },
            { id: 'question_formation', title: 'Asking Everyday Questions' },
          ]
        : [
            { id: 'prepositions', title: 'Common Verb & Preposition Patterns' },
            { id: 'sentence_structure', title: 'Natural Sentence Flow' },
          ];
    for (const st of starterTopics) {
      const id = `rec-starter-${st.id}`;
      if (dismissed.has(id)) continue;
      recs.push({
        id,
        type: 'grammar',
        targetId: st.id,
        title: st.title,
        reason: `Optional ${level}-level starter practice — no personal mistake history recorded yet.`,
        personalized: false,
        route: 'grammar',
      });
    }
  }

  return recs.slice(0, 4);
}

/**
 * Build a concise, consented educational memory summary for the live AI tutor
 * without injecting historical transcripts or overriding conversation flow.
 */
export function buildAdaptiveTutorMemorySummary(learningState, { educationalMemoryConsent = true } = {}) {
  if (!educationalMemoryConsent || !learningState) {
    return null;
  }

  const activeMistakes = (learningState.mistakes || [])
    .filter((m) => m.status !== 'stabilized')
    .sort((a, b) => b.occurrenceCount - a.occurrenceCount)
    .slice(0, 3)
    .map((m) => `${cleanText(m.grammarConcept, 60)} (${m.occurrenceCount}x)`);

  const practiceWords = (learningState.vocabulary || [])
    .slice(0, 4)
    .map((v) => cleanText(v.wordOrExpression, 40));

  const recentImprovements = (learningState.mistakes || [])
    .filter((m) => m.status === 'improving' || m.status === 'stabilized')
    .slice(0, 2)
    .map((m) => cleanText(m.grammarConcept, 60));

  if (activeMistakes.length === 0 && practiceWords.length === 0 && recentImprovements.length === 0) {
    return null;
  }

  return {
    focusGrammarAreas: activeMistakes,
    practiceVocabulary: practiceWords,
    recentImprovements,
  };
}
