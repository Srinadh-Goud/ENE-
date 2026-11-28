export const STUDY_METHODOLOGY_VERSION = 'e7.v1';

export const DEFAULT_STUDY_CONFIG = {
  studyVersion: 'pilot-2026.1',
  taskVersion: 'parallel-v1',
  practiceDurationMinutes: 5,
  assessmentDurationMinutes: 2,
  topicId: 'everyday_communication',
  difficulty: 'Intermediate',
  interactionModality: 'voice',
  requireAdult18Plus: true,
  requireInstitutionalApprovalNotice: true,
};

export const INFORMED_CONSENT_DISCLOSURE = {
  title: 'ENE 2.0 Exploratory Human-AI Interaction Pilot Study',
  purpose:
    'Understand how conventional self-guided non-AI English practice compares with ENE AI-assisted communication practice across speaking measurements, structured task assessments, and learner perceptions.',
  activities:
    'Voluntary background questions, short standardized speaking tasks before/after each practice mode, a brief non-AI study activity, an ENE AI conversation activity, and short post-activity questionnaires.',
  estimatedDuration: 'Approximately 20–25 minutes total across both practice modes.',
  measurementsCollected:
    'Automated speech timing, pause counts, speaking rate (where reliable), acoustic F0 dispersion summary, finalized transcripts (only if consented), standardized rubric ratings, and questionnaire answers.',
  aiProcessingDisclosure:
    'Audio recordings during speaking assessments and the AI practice condition are processed transiently by Google Gemini models. Standardized assessment rubrics apply the exact same configuration cleanly to both conditions without exposing condition labels where practical.',
  storageAndAccess:
    'Records use a pseudonymous code (e.g., HAI-XXXX-XXXX) separated from ordinary learner usage. Account credentials and participant-level datasets are accessible only to authorized researchers. Pseudonymous research data helps protect privacy but is NOT claimed to be completely anonymous.',
  voluntaryAndWithdrawal:
    'Participation is completely voluntary, restricted to consenting adults (18+), and never required to use ENE 2.0. You may pause, stop, or withdraw and delete your research record at any time.',
};

export function generateStudyParticipantCode(rng = Math.random) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = () =>
    Array.from({ length: 4 }, () => alphabet[Math.floor(rng() * alphabet.length)]).join('');
  return `HAI-${block()}-${block()}`;
}

/**
 * Deterministic balanced sequence allocator (AB vs BA) across registered non-withdrawn participants.
 */
export function assignBalancedConditionOrder(existingParticipants = []) {
  const active = (Array.isArray(existingParticipants) ? existingParticipants : []).filter(
    (p) => p && !p.withdrawn
  );
  const countAB = active.filter((p) => p.conditionOrder === 'AB').length;
  const countBA = active.filter((p) => p.conditionOrder === 'BA').length;
  return countAB <= countBA ? 'AB' : 'BA';
}

export const NON_AI_BASELINE_UNITS = {
  everyday_communication: {
    topicId: 'everyday_communication',
    title: 'Everyday Plans & Explanations (Non-AI Study Guide)',
    promptSummary: 'Practice describing daily routines, weekend plans, and explaining polite schedule changes using static reference guides.',
    referenceSentences: [
      'Usually I finish my college work around five, and then I help at home.',
      'Sorry, something urgent came up this evening—could we move our call to tomorrow morning?',
      'Last weekend I visited my cousin, and we cooked dinner together.',
    ],
    grammarNotes: [
      {
        rule: 'Use simple present for daily habits ("I wake up", "I travel") and simple past for completed events ("I visited", "went").',
        wrong: 'Yesterday I go to the market and buy fruit.',
        right: 'Yesterday I went to the market and bought fruit.',
      },
      {
        rule: 'State the reason clearly after "because" instead of leaving fragments disconnected.',
        wrong: 'I late yesterday traffic problem.',
        right: 'I arrived late yesterday because traffic was heavy.',
      },
    ],
    vocabularyExamples: [
      { term: 'something came up', meaning: 'an unexpected plan or task appeared', example: 'Sorry, something came up at work.' },
      { term: 'catch up on', meaning: 'finish delayed work or talk after a break', example: 'Let us catch up over coffee tomorrow.' },
      { term: 'head back', meaning: 'return home or to your starting place', example: 'I need to head back before seven.' },
    ],
    selfPracticePrompts: [
      'Explain aloud for 90 seconds what your typical weekday evening looks like.',
      'Practice politely rescheduling a friend meetup because of family errands.',
    ],
    selfExercises: [
      {
        id: 'base-ev-1',
        prompt: 'Choose the natural past-tense sentence:',
        options: [
          'Yesterday I am going to the library at four.',
          'Yesterday I went to the library at four.',
          'Yesterday I go to the library at four.',
        ],
        expectedAnswer: 'Yesterday I went to the library at four.',
        explanation: 'Completed past events require simple past ("went").',
      },
      {
        id: 'base-ev-2',
        prompt: 'Pick the clear polite rescheduling sentence:',
        options: [
          'Tomorrow we meet because today no time.',
          'Could we reschedule to tomorrow morning? Something urgent came up today.',
          'Change meeting tomorrow immediately.',
        ],
        expectedAnswer: 'Could we reschedule to tomorrow morning? Something urgent came up today.',
        explanation: '"Could we reschedule..." plus a brief reason sounds polite and natural.',
      },
    ],
  },
  career_communication: {
    topicId: 'career_communication',
    title: 'Introducing Your Skills & Projects (Non-AI Study Guide)',
    promptSummary: 'Prepare structured project summaries and technical self-introductions using printed examples and static rules.',
    referenceSentences: [
      'I am a final-year student focusing on web applications, and I recently built an attendance tracker.',
      'My main responsibility was designing the database queries and testing API responses.',
      'The hardest challenge was handling slow network connections smoothly.',
    ],
    grammarNotes: [
      {
        rule: 'Describe ongoing skills in present simple ("focus on", "work with") and completed project contributions in past simple ("built", "tested").',
        wrong: 'In that project I am building the login screen last semester.',
        right: 'In that project I built the login screen last semester.',
      },
    ],
    vocabularyExamples: [
      { term: 'primary contribution', meaning: 'the main part you personally built or led', example: 'My primary contribution was the analytics chart.' },
      { term: 'trade-off', meaning: 'a balance between two competing technical benefits', example: 'There is a speed-versus-accuracy trade-off here.' },
    ],
    selfPracticePrompts: [
      'Speak aloud for 90 seconds introducing a project you built, your personal role, and one challenge solved.',
      'Summarize why you chose one tool over another using simple everyday English.',
    ],
    selfExercises: [
      {
        id: 'base-car-1',
        prompt: 'Select the clearest project contribution sentence:',
        options: [
          'I built the authentication backend and wrote automated tests for it.',
          'Project authentication was done in backend testing very much.',
          'I am build authentication last month.',
        ],
        expectedAnswer: 'I built the authentication backend and wrote automated tests for it.',
        explanation: 'Active past-simple verbs ("built", "wrote") communicate ownership cleanly.',
      },
    ],
  },
};

export function getBaselineUnit(topicId) {
  return NON_AI_BASELINE_UNITS[topicId] || NON_AI_BASELINE_UNITS.everyday_communication;
}

export const STANDARDIZED_ASSESSMENT_TASKS = {
  pre_non_ai: {
    taskId: 'task-pre-a',
    timing: 'pre',
    title: 'Standardized Speaking Task A1 (Pre-Practice)',
    instruction:
      'Speak clearly for up to 2 minutes in your own words. Address all 3 points: (1) describe a useful skill or hobby you practice regularly, (2) share one recent moment when it helped you, and (3) explain what you want to improve next. No hints or coaching are provided during standardized tasks.',
  },
  post_non_ai: {
    taskId: 'task-post-a',
    timing: 'post',
    title: 'Standardized Speaking Task A2 (Post-Practice)',
    instruction:
      'Speak clearly for up to 2 minutes in your own words. Address all 3 points: (1) explain a change or challenge in your daily schedule recently, (2) describe how you communicated or resolved it, and (3) share advice you would give a friend in a similar situation.',
  },
  pre_ai: {
    taskId: 'task-pre-b',
    timing: 'pre',
    title: 'Standardized Speaking Task B1 (Pre-Practice)',
    instruction:
      'Speak clearly for up to 2 minutes in your own words. Address all 3 points: (1) describe a meaningful project, assignment, or household responsibility you handled, (2) explain the steps you took, and (3) share what surprised or challenged you.',
  },
  post_ai: {
    taskId: 'task-post-b',
    timing: 'post',
    title: 'Standardized Speaking Task B2 (Post-Practice)',
    instruction:
      'Speak clearly for up to 2 minutes in your own words. Address all 3 points: (1) describe an upcoming goal in your studies or work, (2) explain how you plan to explain it clearly to another person, and (3) mention one question another person might ask you.',
  },
};

export const PRE_STUDY_QUESTIONS = [
  { key: 'selfProficiency', label: 'Self-reported English speaking proficiency', options: ['Beginner', 'Intermediate', 'Advanced'] },
  { key: 'speakingFrequency', label: 'How often do you speak English aloud each week?', options: ['Rarely (0–1 days)', 'Sometimes (2–3 days)', 'Frequently (4–7 days)'] },
  { key: 'priorAiExperience', label: 'Previous experience with AI language learning tools', options: ['None', 'Tried briefly', 'Use regularly'] },
  { key: 'speakingComfort', label: 'Current comfort expressing thoughts in English (1 = Very uncomfortable, 5 = Very comfortable)', options: ['1', '2', '3', '4', '5'] },
];

export const POST_CONDITION_LIKERT_SCALE = [
  { value: 1, label: 'Strongly disagree' },
  { value: 2, label: 'Disagree' },
  { value: 3, label: 'Neither agree nor disagree' },
  { value: 4, label: 'Agree' },
  { value: 5, label: 'Strongly agree' },
];

export const POST_CONDITION_LIKERT_ITEMS = [
  { key: 'easyToUse', prompt: 'The practice activity was easy to use.' },
  { key: 'instructionsClear', prompt: 'I understood the instructions clearly.' },
  { key: 'comfortableExpressing', prompt: 'I felt comfortable expressing my thoughts.' },
  { key: 'practicedEffectively', prompt: 'The activity helped me practice English effectively.' },
  { key: 'understoodImprovements', prompt: 'I understood what I needed to improve.' },
  { key: 'useAgain', prompt: 'I would like to use this method again.' },
];

export const NEUTRAL_METHOD_CHOICES = [
  'Non-AI Practice',
  'ENE AI-Assisted Practice',
  'Both equally',
  'Neither',
  'No preference',
];

export function validatePreStudyResponses(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  for (const q of PRE_STUDY_QUESTIONS) {
    if (!q.options.includes(String(input[q.key] || ''))) {
      return { valid: false, error: `Please answer: "${q.label}".` };
    }
  }
  return { valid: true };
}

export function validatePostConditionQuestionnaire(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  for (const item of POST_CONDITION_LIKERT_ITEMS) {
    const val = Number(input[item.key]);
    if (!Number.isInteger(val) || val < 1 || val > 5) {
      return { valid: false, error: `Please select a 1–5 rating for: "${item.prompt}".` };
    }
  }
  return { valid: true };
}

export function validateFinalComparativeQuestionnaire(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  for (const key of [
    'preferredMethod',
    'moreHelpfulMethod',
    'moreNaturalMethod',
    'identifiedDifficultiesMethod',
  ]) {
    if (!NEUTRAL_METHOD_CHOICES.includes(String(input[key] || ''))) {
      return { valid: false, error: 'Please complete all method comparison questions (neutral options are available).' };
    }
  }
  return { valid: true };
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

export function computeMetricDescriptiveStats(values = []) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  const n = nums.length;
  if (n === 0) {
    return { n: 0, mean: null, median: null, stdDev: null, min: null, max: null };
  }
  const sorted = [...nums].sort((a, b) => a - b);
  const sum = nums.reduce((acc, x) => acc + x, 0);
  const mean = sum / n;
  const median =
    n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const variance =
    n > 1 ? nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (n - 1) : 0;

  return {
    n,
    mean: round2(mean),
    median: round2(median),
    stdDev: n > 1 ? round2(Math.sqrt(variance)) : null,
    min: round2(sorted[0]),
    max: round2(sorted[n - 1]),
  };
}

function extractAssessmentMetric(assessment, metricKey) {
  if (!assessment) return null;
  if (metricKey === 'speakingDurationSeconds') {
    return assessment.speechMeasurements?.learnerSpeakingSeconds ?? null;
  }
  if (metricKey === 'speakingRateWpm') {
    return assessment.transcriptMeasurements?.speakingRateReliable
      ? assessment.transcriptMeasurements?.speakingRateWpm ?? null
      : null;
  }
  if (metricKey === 'pauseFrequencyPerMinute') {
    return assessment.speechMeasurements?.pauseFrequencyPerSpeakingMinute ?? null;
  }
  if (metricKey === 'rubricOverallScore') {
    return typeof assessment.rubric?.overallClarityRating === 'number'
      ? assessment.rubric.overallClarityRating
      : null;
  }
  return null;
}

const COMPARED_METRICS = [
  { key: 'speakingDurationSeconds', label: 'Speaking Duration', unit: 's' },
  { key: 'speakingRateWpm', label: 'Reliable Speaking Rate', unit: 'WPM' },
  { key: 'pauseFrequencyPerMinute', label: 'Pause Frequency', unit: 'pauses/min' },
  { key: 'rubricOverallScore', label: 'Rubric Overall Rating (1–5)', unit: 'rating' },
];

/**
 * Computes transparent small-N descriptive statistics and strictly matched paired differences
 * strictly from real consented, non-withdrawn participant records.
 */
export function computeResearchStudyAnalytics(participants = []) {
  const validRecords = (Array.isArray(participants) ? participants : []).filter(
    (p) => p && p.consent?.consented === true && !p.withdrawn
  );
  const withdrawnCount = (Array.isArray(participants) ? participants : []).filter(
    (p) => p && p.withdrawn
  ).length;
  const completed = validRecords.filter((p) => p.completedAt);
  const incomplete = validRecords.filter((p) => !p.completedAt);

  const sequenceDistribution = {
    AB: validRecords.filter((p) => p.conditionOrder === 'AB').length,
    BA: validRecords.filter((p) => p.conditionOrder === 'BA').length,
  };

  const pairedComparisons = {};
  for (const m of COMPARED_METRICS) {
    const nonAiPre = [];
    const nonAiPost = [];
    const aiPre = [];
    const aiPost = [];
    const nonAiDeltaList = [];
    const aiDeltaList = [];
    const postDiffAiMinusNonAi = [];
    const changeDiffAiMinusNonAi = [];

    for (const p of validRecords) {
      const aList = Array.isArray(p.assessments) ? p.assessments : [];
      const findA = (cond, timing) => aList.find((x) => x.condition === cond && x.timing === timing);
      const pNonPre = extractAssessmentMetric(findA('non_ai', 'pre'), m.key);
      const pNonPost = extractAssessmentMetric(findA('non_ai', 'post'), m.key);
      const pAiPre = extractAssessmentMetric(findA('ai', 'pre'), m.key);
      const pAiPost = extractAssessmentMetric(findA('ai', 'post'), m.key);

      if (pNonPre !== null) nonAiPre.push(pNonPre);
      if (pNonPost !== null) nonAiPost.push(pNonPost);
      if (pAiPre !== null) aiPre.push(pAiPre);
      if (pAiPost !== null) aiPost.push(pAiPost);

      const hasNonDelta = pNonPre !== null && pNonPost !== null;
      const hasAiDelta = pAiPre !== null && pAiPost !== null;
      if (hasNonDelta) nonAiDeltaList.push(round2(pNonPost - pNonPre));
      if (hasAiDelta) aiDeltaList.push(round2(pAiPost - pAiPre));

      if (pNonPost !== null && pAiPost !== null) {
        postDiffAiMinusNonAi.push({
          participantCode: p.participantCode,
          nonAiPost: pNonPost,
          aiPost: pAiPost,
          diff: round2(pAiPost - pNonPost),
        });
      }
      if (hasNonDelta && hasAiDelta) {
        const dNon = pNonPost - pNonPre;
        const dAi = pAiPost - pAiPre;
        changeDiffAiMinusNonAi.push(round2(dAi - dNon));
      }
    }

    pairedComparisons[m.key] = {
      label: m.label,
      unit: m.unit,
      nonAiPostStats: computeMetricDescriptiveStats(nonAiPost),
      aiPostStats: computeMetricDescriptiveStats(aiPost),
      nonAiPreToPostChangeStats: computeMetricDescriptiveStats(nonAiDeltaList),
      aiPreToPostChangeStats: computeMetricDescriptiveStats(aiDeltaList),
      pairedPostCount: postDiffAiMinusNonAi.length,
      pairedPostDifferences: postDiffAiMinusNonAi,
      pairedPostMeanDiff: computeMetricDescriptiveStats(postDiffAiMinusNonAi.map((d) => d.diff)).mean,
      pairedChangeCount: changeDiffAiMinusNonAi.length,
      pairedChangeMeanDiff: computeMetricDescriptiveStats(changeDiffAiMinusNonAi).mean,
    };
  }

  // Questionnaire Likert distributions (per condition & item)
  const questionnaireDistributions = { non_ai: {}, ai: {} };
  for (const cond of ['non_ai', 'ai']) {
    for (const item of POST_CONDITION_LIKERT_ITEMS) {
      const vals = [];
      const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      for (const p of validRecords) {
        const q = cond === 'non_ai' ? p.questionnaires?.postNonAi : p.questionnaires?.postAi;
        const score = Number(q?.[item.key]);
        if (Number.isInteger(score) && score >= 1 && score <= 5) {
          vals.push(score);
          counts[score] += 1;
        }
      }
      questionnaireDistributions[cond][item.key] = {
        prompt: item.prompt,
        stats: computeMetricDescriptiveStats(vals),
        counts,
      };
    }
  }

  // Final comparative preferences
  const preferenceDistribution = {};
  for (const choice of NEUTRAL_METHOD_CHOICES) preferenceDistribution[choice] = 0;
  for (const p of validRecords) {
    const pref = p.questionnaires?.finalComparative?.preferredMethod;
    if (pref && pref in preferenceDistribution) {
      preferenceDistribution[pref] += 1;
    }
  }

  const totalDeviations = validRecords.reduce(
    (acc, p) => acc + (Array.isArray(p.protocolDeviations) ? p.protocolDeviations.length : 0),
    0
  );

  return {
    methodologyVersion: STUDY_METHODOLOGY_VERSION,
    consentedParticipants: validRecords.length,
    completedParticipants: completed.length,
    incompleteParticipants: incomplete.length,
    withdrawnParticipants: withdrawnCount,
    sequenceDistribution,
    totalProtocolDeviations: totalDeviations,
    pairedComparisons,
    questionnaireDistributions,
    preferenceDistribution,
  };
}

export const RESEARCH_CODEBOOK = [
  { column: 'participantCode', description: 'Pseudonymous participant identifier (never direct PII)', unitOrScale: 'HAI-XXXX-XXXX' },
  { column: 'studyVersion', description: 'Study protocol configuration version', unitOrScale: 'string' },
  { column: 'condition', description: 'Experimental condition assigned/completed', unitOrScale: 'non_ai | ai' },
  { column: 'conditionOrder', description: 'Counterbalanced sequence', unitOrScale: 'AB | BA' },
  { column: 'taskId', description: 'Standardized parallel assessment task ID', unitOrScale: 'task-pre-a / post-a / pre-b / post-b' },
  { column: 'assessmentStage', description: 'Pre-practice or post-practice assessment timing', unitOrScale: 'pre | post' },
  { column: 'interactionModality', description: 'Recorded modality used', unitOrScale: 'voice | text | video | multimodal' },
  { column: 'speakingDurationSeconds', description: 'E1 unmuted learner speaking time', unitOrScale: 'seconds' },
  { column: 'speakingRateWpm', description: 'Reliable learner WPM (null if <10s or non-Latin)', unitOrScale: 'words/min' },
  { column: 'pauseFrequencyPerMinute', description: 'Meaningful pauses >=400ms per speaking minute', unitOrScale: 'pauses/min' },
  { column: 'rubricOverallRating', description: 'Task rubric rating (1–5) anchored to criteria', unitOrScale: '1..5 integer' },
  { column: 'ratedBy', description: 'Origin of rubric rating', unitOrScale: 'ai | human' },
  { column: 'methodologyVersion', description: 'ENE E7 research measurement schema', unitOrScale: 'e7.v1' },
];

export function exportResearchStudyJson(participants = [], config = DEFAULT_STUDY_CONFIG) {
  const analytics = computeResearchStudyAnalytics(participants);
  const exportedRows = [];

  for (const p of Array.isArray(participants) ? participants : []) {
    if (!p || p.consent?.consented !== true || p.withdrawn) continue;
    exportedRows.push({
      participantCode: p.participantCode,
      studyVersion: p.studyVersion || config.studyVersion,
      taskVersion: p.taskVersion || config.taskVersion,
      conditionOrder: p.conditionOrder,
      interactionModality: p.interactionModality,
      completed: Boolean(p.completedAt),
      practiceDurationsSeconds: {
        non_ai: p.conditionProgress?.nonAiPracticeSeconds ?? null,
        ai: p.conditionProgress?.aiPracticeSeconds ?? null,
      },
      aiFeaturesUsed: p.conditionProgress?.aiFeaturesUsed ?? [],
      assessments: (p.assessments || []).map((a) => ({
        taskId: a.taskId,
        condition: a.condition,
        assessmentStage: a.timing,
        modality: a.modality,
        speakingDurationSeconds: a.speechMeasurements?.learnerSpeakingSeconds ?? null,
        learnerWordCount: a.transcriptMeasurements?.learnerWordCount ?? null,
        speakingRateWpm: a.transcriptMeasurements?.speakingRateReliable
          ? a.transcriptMeasurements?.speakingRateWpm
          : null,
        pauseFrequencyPerMinute: a.speechMeasurements?.pauseFrequencyPerSpeakingMinute ?? null,
        averagePauseDurationSeconds: a.speechMeasurements?.averagePauseDurationSeconds ?? null,
        pitchStdDevHz: a.audioMeasurements?.pitchStdDevHz ?? null,
        rubricOverallRating: a.rubric?.overallClarityRating ?? null,
        rubricRatedBy: a.rubric?.ratedBy ?? null,
        availability: a.availability ?? null,
      })),
      questionnaires: p.questionnaires ?? {},
      protocolDeviations: p.protocolDeviations ?? [],
    });
  }

  return JSON.stringify(
    {
      exportType: 'hai_comparative_study_dataset',
      methodologyVersion: STUDY_METHODOLOGY_VERSION,
      generatedAt: new Date().toISOString(),
      codebook: RESEARCH_CODEBOOK,
      descriptiveAnalytics: analytics,
      participants: exportedRows,
    },
    null,
    2
  );
}

function csvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportResearchStudyCsv(participants = [], config = DEFAULT_STUDY_CONFIG) {
  const headers = [
    'participantCode',
    'studyVersion',
    'condition',
    'conditionOrder',
    'taskId',
    'assessmentStage',
    'interactionModality',
    'practiceDurationSeconds',
    'speakingDurationSeconds',
    'speakingRateWpm',
    'pauseFrequencyPerMinute',
    'rubricOverallRating',
    'ratedBy',
    'protocolDeviationCount',
    'methodologyVersion',
  ];

  const rows = [headers.join(',')];
  for (const p of Array.isArray(participants) ? participants : []) {
    if (!p || p.consent?.consented !== true || p.withdrawn) continue;
    for (const a of p.assessments || []) {
      const pDur =
        a.condition === 'ai'
          ? p.conditionProgress?.aiPracticeSeconds ?? ''
          : p.conditionProgress?.nonAiPracticeSeconds ?? '';
      rows.push(
        [
          p.participantCode,
          p.studyVersion || config.studyVersion,
          a.condition,
          p.conditionOrder,
          a.taskId,
          a.timing,
          a.modality || p.interactionModality,
          pDur,
          a.speechMeasurements?.learnerSpeakingSeconds ?? '',
          a.transcriptMeasurements?.speakingRateReliable
            ? a.transcriptMeasurements?.speakingRateWpm ?? ''
            : '',
          a.speechMeasurements?.pauseFrequencyPerSpeakingMinute ?? '',
          a.rubric?.overallClarityRating ?? '',
          a.rubric?.ratedBy ?? '',
          (p.protocolDeviations || []).length,
          STUDY_METHODOLOGY_VERSION,
        ]
          .map(csvCell)
          .join(',')
      );
    }
  }

  return rows.join('\n');
}
