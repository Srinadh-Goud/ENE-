export const BILINGUAL_MODES = [
  {
    id: 'native_supported',
    label: 'Native-Language Supported',
    description: 'English phrasings paired with helpful native-language explanations.',
    tutorGuidance:
      'Use clear English alongside brief helpful explanations in the learner’s native language when introducing tricky expressions or clarifying doubts.',
  },
  {
    id: 'balanced_bilingual',
    label: 'Balanced Bilingual',
    description: 'Encourages English conversation while welcoming native-language support whenever needed.',
    tutorGuidance:
      'Speak mostly in natural English, step in with native-language help when the learner gets stuck or switches languages, and return to English gently.',
  },
  {
    id: 'english_immersion',
    label: 'English Immersion',
    description: 'Primarily English practice with native-language clarification available on request.',
    tutorGuidance:
      'Stay primarily in natural English unless the learner explicitly asks for an explanation in their native language.',
  },
];

export const PRONUNCIATION_CATEGORIES = [
  { id: 'word', label: 'Individual Words' },
  { id: 'expression', label: 'Common Expressions' },
  { id: 'sentence', label: 'Complete Sentences' },
  { id: 'confused', label: 'Frequently Confused Words' },
  { id: 'stress', label: 'Word Stress' },
  { id: 'syllable', label: 'Syllable Practice' },
  { id: 'practical', label: 'Practical Communication' },
];

export const PRONUNCIATION_EXERCISES = [
  {
    id: 'pron-schedule',
    category: 'word',
    difficulty: 'Intermediate',
    targetText: 'schedule',
    syllables: 'sched·ule (2 syllables)',
    stressPlacement: 'Stress on the 1st syllable: SCHED-ule',
    approximateAid: 'SKED-jool (US) or SHED-yool (UK/Indian English — both are standard)',
    alternativesNote: 'Both /ˈskɛdʒuːl/ and /ˈʃɛdʒuːl/ are standard regional pronunciations.',
    exampleSentence: 'Could you share the meeting schedule for tomorrow?',
    guidanceTip: 'Keep the first syllable strong and crisp; the second syllable stays softer.',
  },
  {
    id: 'pron-colleague',
    category: 'word',
    difficulty: 'Intermediate',
    targetText: 'colleague',
    syllables: 'col·league (2 syllables)',
    stressPlacement: 'Stress on the 1st syllable: COL-league',
    approximateAid: 'KOL-eeg (the final "ue" is silent)',
    alternativesNote: 'Ends with a clean "-eeg" sound rather than pronouncing "-u-e".',
    exampleSentence: 'My colleague helped me review the report.',
    guidanceTip: 'Drop the silent "-ue" at the end so it rhymes loosely with "league".',
  },
  {
    id: 'pron-comfortable',
    category: 'syllable',
    difficulty: 'Beginner',
    targetText: 'comfortable',
    syllables: 'com·fort·a·ble (3–4 syllables in natural speech)',
    stressPlacement: 'Stress on the 1st syllable: COM-fort-a-ble',
    approximateAid: 'KUMF-ter-bul (often 3 smooth beats in conversation) or KUM-for-tuh-bul',
    alternativesNote: 'Both 3-syllable relaxed and 4-syllable careful pronunciations are widely understood.',
    exampleSentence: 'I feel much more comfortable speaking English now.',
    guidanceTip: 'Focus energy on the first beat "COM-", keeping the ending light.',
  },
  {
    id: 'pron-development',
    category: 'stress',
    difficulty: 'Intermediate',
    targetText: 'development',
    syllables: 'de·vel·op·ment (4 syllables)',
    stressPlacement: 'Stress on the 2nd syllable: de-VEL-op-ment',
    approximateAid: 'dih-VEL-uhp-muhnt',
    alternativesNote: 'Strongest lift is on "-VEL-", not on "de-" or "-ment".',
    exampleSentence: 'We discussed the software development timeline.',
    guidanceTip: 'Lift your voice slightly on "VEL" and relax on "op-ment".',
  },
  {
    id: 'pron-present-pair',
    category: 'stress',
    difficulty: 'Advanced',
    targetText: 'I will present the present project tomorrow.',
    syllables: 'pre·sent (2 syllables)',
    stressPlacement: 'Verb: pre-SENT (2nd syllable) · Noun/Adj: PRE-sent (1st syllable)',
    approximateAid: 'pri-ZENT (verb = give/show) vs PREZ-uhnt (noun/adj = current/gift)',
    alternativesNote: 'Shifting stress separates the action ("present a plan") from the adjective ("present situation").',
    exampleSentence: 'I will pre-SENT our PRE-sent results.',
    guidanceTip: 'Pause lightly before key verbs to hear the stress contrast cleanly.',
  },
  {
    id: 'pron-confused-live-leave',
    category: 'confused',
    difficulty: 'Beginner',
    targetText: 'I live near the station, and I leave at eight.',
    syllables: 'live (1) / leave (1)',
    stressPlacement: 'Single-syllable vowel length contrast',
    approximateAid: '"live" = short relaxed i (lih-v) · "leave" = longer tense ee (lee-v)',
    alternativesNote: 'Holding the vowel slightly longer in "leave" separates it clearly from "live".',
    exampleSentence: 'We live nearby, so we leave home at 8 AM.',
    guidanceTip: 'Keep "live" short and quick; stretch the "ee" sound slightly in "leave".',
  },
  {
    id: 'pron-confused-work-walk',
    category: 'confused',
    difficulty: 'Beginner',
    targetText: 'I walk to work every morning.',
    syllables: 'walk (1) / work (1)',
    stressPlacement: 'Single-syllable vowel contrast',
    approximateAid: '"walk" = open "aw/oh" sound · "work" = central "er" sound',
    alternativesNote: 'Regional varieties handle final "r" differently (rhotic vs non-rhotic), and both are valid.',
    exampleSentence: 'After a short walk, I start my work.',
    guidanceTip: 'Round your lips slightly on "walk" and keep "work" closer to a steady "er".',
  },
  {
    id: 'pron-expr-looking-forward',
    category: 'expression',
    difficulty: 'Intermediate',
    targetText: 'I am looking forward to working with you.',
    syllables: 'look·ing for·ward to',
    stressPlacement: 'Main stress on "LOOK-ing FOR-ward"',
    approximateAid: 'looking FOR-werd to',
    alternativesNote: '"I\'m looking forward to..." (contracted) is very natural in conversation.',
    exampleSentence: 'Thank you for your time—I am looking forward to our next call.',
    guidanceTip: 'Link "forward to" smoothly without stopping between every word.',
  },
  {
    id: 'pron-sentence-clarify',
    category: 'sentence',
    difficulty: 'Intermediate',
    targetText: "Could you clarify the schedule for tomorrow's team meeting?",
    syllables: 'clar·i·fy (3 syllables, stress on CLAR)',
    stressPlacement: 'Focus beats: CLAR-ify, SCHED-ule, to-MOR-row, MEET-ing',
    approximateAid: 'KLAR-uh-fai',
    alternativesNote: 'Polite upward or gentle neutral intonation at the end works well.',
    exampleSentence: 'Could you clarify the schedule for tomorrow?',
    guidanceTip: 'Speak at a comfortable steady pace—clarity matters more than speed.',
  },
  {
    id: 'pron-practical-repeat',
    category: 'practical',
    difficulty: 'Beginner',
    targetText: 'Could you please repeat that a bit more slowly?',
    syllables: 're·peat (stress on PEAT) · slow·ly (stress on SLOW)',
    stressPlacement: 'Key words: PLEASE, re-PEAT, SLOW-ly',
    approximateAid: 'ri-PEET · SLOH-lee',
    alternativesNote: 'Very useful everyday phrase whenever someone speaks too fast.',
    exampleSentence: 'Sorry, I missed that part—could you please repeat that slowly?',
    guidanceTip: 'Keep "Could you please" light and emphasize "repeat" and "slowly".',
  },
];

const CONTRACTION_PAIRS = [
  ["i'm", 'i am'],
  ["you're", 'you are'],
  ["we're", 'we are'],
  ["they're", 'they are'],
  ["he's", 'he is'],
  ["she's", 'she is'],
  ["it's", 'it is'],
  ["don't", 'do not'],
  ["didn't", 'did not'],
  ["can't", 'cannot'],
  ["won't", 'will not'],
  ["tomorrow's", 'tomorrows'],
];

export function tokenizeForAlignment(text) {
  let normalized = String(text || '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .trim();

  for (const [shortForm, expanded] of CONTRACTION_PAIRS) {
    const escaped = shortForm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    normalized = normalized.replace(new RegExp(`\\b${escaped}\\b`, 'g'), expanded);
  }

  const rawTokens = normalized.match(/[\p{L}\p{N}]+/gu) || [];
  // Collapse unintended immediate ASR stutters/duplicates when length > 1? Wait: preserve deliberate words,
  // only collapse consecutive 3+ identical ASR hallucinations.
  const out = [];
  for (const tok of rawTokens) {
    if (out.length >= 2 && out[out.length - 1] === tok && out[out.length - 2] === tok) {
      continue;
    }
    out.push(tok);
  }
  return out;
}

/**
 * Needleman-Wunsch deterministic word sequence alignment between target sentence and
 * recognized transcript. Clearly distinguished from phoneme-level pronunciation scoring.
 */
export function alignPronunciationTranscript(targetText, recognizedText) {
  const targetWords = tokenizeForAlignment(targetText);
  const recognizedWords = tokenizeForAlignment(recognizedText);

  if (targetWords.length === 0 || recognizedWords.length === 0) {
    return {
      assessmentMethod: 'recognition_word_alignment',
      assessmentStatus: recognizedWords.length === 0 ? 'no_speech' : 'uncertain_recognition',
      targetWords,
      recognizedWords,
      matchedWords: [],
      missingWords: targetWords,
      additionalWords: recognizedWords,
      substitutedWords: [],
      wordMatchRatio: null,
      guidanceSummary:
        recognizedWords.length === 0
          ? 'No clear spoken words were recognized. Check your microphone or try speaking a little closer and retry.'
          : 'Target prompt could not be tokenized.',
    };
  }

  const n = targetWords.length;
  const m = recognizedWords.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));

  for (let i = 0; i <= n; i++) dp[i][0] = -i;
  for (let j = 0; j <= m; j++) dp[0][j] = -j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const match = dp[i - 1][j - 1] + (targetWords[i - 1] === recognizedWords[j - 1] ? 2 : -1);
      const del = dp[i - 1][j] - 1;
      const ins = dp[i][j - 1] - 1;
      dp[i][j] = Math.max(match, del, ins);
    }
  }

  const matchedWords = [];
  const missingWords = [];
  const additionalWords = [];
  const substitutedWords = [];

  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      dp[i][j] === dp[i - 1][j - 1] + (targetWords[i - 1] === recognizedWords[j - 1] ? 2 : -1)
    ) {
      if (targetWords[i - 1] === recognizedWords[j - 1]) {
        matchedWords.unshift(targetWords[i - 1]);
      } else {
        substitutedWords.unshift({
          expected: targetWords[i - 1],
          recognized: recognizedWords[j - 1],
        });
      }
      i -= 1;
      j -= 1;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] - 1) {
      missingWords.unshift(targetWords[i - 1]);
      i -= 1;
    } else {
      additionalWords.unshift(recognizedWords[j - 1]);
      j -= 1;
    }
  }

  const wordMatchRatio = Math.round((matchedWords.length / targetWords.length) * 100) / 100;

  let assessmentStatus = 'partial';
  let guidanceSummary = '';

  if (matchedWords.length === targetWords.length && additionalWords.length === 0) {
    assessmentStatus = 'matched';
    guidanceSummary = 'All target words were clearly recognized in order.';
  } else if (wordMatchRatio === 0 && recognizedWords.length <= 2) {
    assessmentStatus = 'uncertain_recognition';
    guidanceSummary =
      'Speech recognition was uncertain on this attempt. Please retry—a single uncertain recognition never means your pronunciation is wrong.';
  } else {
    assessmentStatus = 'partial';
    const parts = [];
    if (matchedWords.length > 0) parts.push(`Matched ${matchedWords.length}/${targetWords.length} target word(s)`);
    if (missingWords.length > 0) parts.push(`not recognized: ${missingWords.join(', ')}`);
    if (substitutedWords.length > 0) {
      parts.push(
        `heard differently: ${substitutedWords.map((s) => `"${s.expected}" as "${s.recognized}"`).join('; ')}`
      );
    }
    guidanceSummary = `${parts.join(' · ')}. Note: recognition reflects what ASR transcribed, not regional accent quality.`;
  }

  return {
    assessmentMethod: 'recognition_word_alignment',
    assessmentStatus,
    targetWords,
    recognizedWords,
    matchedWords,
    missingWords,
    additionalWords,
    substitutedWords,
    wordMatchRatio,
    guidanceSummary,
  };
}
