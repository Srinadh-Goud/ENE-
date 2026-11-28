import type { TranscriptEntry } from '../types/voice.ts';
import type { FillerCandidateDetail } from './types.ts';

export interface TranscriptAnalyticsSummary {
  learnerTurns: number;
  tutorTurns: number;
  learnerWordCount: number;
  tutorWordCount: number;
  speakingRateWpm: number | null;
  speakingRateReliable: boolean;
  speakingRateNote: string | null;
  multilingualOrNonLatinDetected: boolean;
  definiteFillerCount: number;
  uncertainFillerCount: number;
  fillerCandidates: FillerCandidateDetail[];
  finalizedTurnCount: number;
}

const DEFINITE_FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'erm', 'er', 'hmm', 'mm', 'ah']);
const UNCERTAIN_SINGLE_FILLERS = new Set(['actually', 'basically', 'literally', 'well']);
const UNCERTAIN_PHRASE_FILLERS = ['you know', 'i mean', 'sort of', 'kind of'] as const;

const NON_LATIN_LETTER_RE =
  /[\u0900-\u0DFF\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/;
const LATIN_WORD_RE = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/;
const TOKEN_RE = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

// Grammatical "like" contexts that should NOT be flagged as hesitation fillers.
const GRAMMATICAL_LIKE_PREV_RE =
  /\b(would|should|could|might|may|do|don't|didn't|really|also|looks|look|looked|sounds|sound|feels|feel|seems|seem|acts|act|something|nothing|anything|things|just|more|much|very|i|you|we|they|people|to|not)$/i;
const GRAMMATICAL_LIKE_NEXT_RE =
  /^(a|an|the|this|that|these|those|me|you|him|her|it|us|them|my|your|his|their|our|his|to|doing|going|working|reading|watching|speaking|playing|coffee|tea|music|english|movies|travel)\b/i;

/**
 * Collapse duplicate finalized fragments that share the same role and turnId
 * without removing intentional repeated words inside a learner utterance.
 */
export function deduplicateFinalizedTranscripts(transcripts: TranscriptEntry[]): TranscriptEntry[] {
  const seenTurns = new Set<string>();
  const deduped: TranscriptEntry[] = [];

  for (const entry of transcripts) {
    if (!entry || !entry.text || !entry.text.trim()) continue;
    const key = `${entry.role}:${entry.turnId}`;
    if (entry.finalized && seenTurns.has(key)) {
      continue;
    }
    if (entry.finalized) {
      seenTurns.add(key);
    }
    deduped.push(entry);
  }

  return deduped;
}

export function extractWords(text: string): string[] {
  const matches = text.match(TOKEN_RE);
  return matches ? matches : [];
}

/**
 * Identify context-sensitive filler candidates from finalized learner transcripts.
 * Separates definite hesitation sounds from context-dependent conversational expressions.
 */
export function analyzeFillerCandidates(utterances: string[]): {
  definiteCount: number;
  uncertainCount: number;
  details: FillerCandidateDetail[];
} {
  const definiteCounts = new Map<string, number>();
  const uncertainCounts = new Map<string, number>();

  const bump = (map: Map<string, number>, key: string) => {
    map.set(key, (map.get(key) || 0) + 1);
  };

  for (const rawText of utterances) {
    const lower = rawText.toLowerCase();

    // Phrase candidates
    for (const phrase of UNCERTAIN_PHRASE_FILLERS) {
      const re = new RegExp(`\\b${phrase.replace(/\s+/g, '\\s+')}\\b`, 'g');
      const matches = lower.match(re);
      if (matches) {
        for (let i = 0; i < matches.length; i++) {
          bump(uncertainCounts, phrase);
        }
      }
    }

    // Token-by-token evaluation for single tokens and disambiguated "like"
    const wordMatches = Array.from(lower.matchAll(TOKEN_RE));
    for (let i = 0; i < wordMatches.length; i++) {
      const m = wordMatches[i];
      const token = m[0];
      const start = m.index ?? 0;
      const end = start + token.length;

      if (DEFINITE_FILLERS.has(token)) {
        bump(definiteCounts, token);
        continue;
      }

      if (UNCERTAIN_SINGLE_FILLERS.has(token)) {
        // Only treat "well" as uncertain candidate at clause/sentence start or comma boundary
        if (token === 'well') {
          const before = lower.slice(0, start).trim();
          const after = lower.slice(end).trimStart();
          if (before.length === 0 || /[,.;!?]$/.test(before) || after.startsWith(',')) {
            bump(uncertainCounts, 'well');
          }
        } else {
          bump(uncertainCounts, token);
        }
        continue;
      }

      if (token === 'like') {
        const before = lower.slice(0, start).trim();
        const after = lower.slice(end).trimStart();
        const prevWord = i > 0 ? wordMatches[i - 1][0] : '';
        const nextWord = i + 1 < wordMatches.length ? wordMatches[i + 1][0] : '';
        const commaDelimited = after.startsWith(',') || before.endsWith(',');

        if (
          GRAMMATICAL_LIKE_PREV_RE.test(prevWord) ||
          (!commaDelimited && GRAMMATICAL_LIKE_NEXT_RE.test(nextWord))
        ) {
          continue;
        }
        // Hesitation/filler "like": comma-delimited, utterance-initial filler, or repeated ("like like")
        const repeatedLike = prevWord === 'like' || nextWord === 'like';
        const discourseQuotative = prevWord === 'was' || prevWord === 'were' || prevWord === 'is' || prevWord === 'am';
        if (commaDelimited || repeatedLike || discourseQuotative) {
          bump(uncertainCounts, 'like');
        }
      }
    }
  }

  const details: FillerCandidateDetail[] = [
    ...Array.from(definiteCounts.entries()).map(([token, count]) => ({
      token,
      category: 'definite' as const,
      count,
    })),
    ...Array.from(uncertainCounts.entries()).map(([token, count]) => ({
      token,
      category: 'context_dependent' as const,
      count,
    })),
  ].sort((a, b) => b.count - a.count || a.token.localeCompare(b.token));

  let definiteCount = 0;
  for (const v of definiteCounts.values()) definiteCount += v;
  let uncertainCount = 0;
  for (const v of uncertainCounts.values()) uncertainCount += v;

  return { definiteCount, uncertainCount, details };
}

/**
 * Compute transcript-derived metrics and speaking rate from finalized turns
 * and measured learner speaking duration.
 */
export function computeTranscriptMetrics(
  transcripts: TranscriptEntry[],
  learnerSpeakingSeconds: number | null,
  options: { requireFinalized?: boolean } = {}
): TranscriptAnalyticsSummary {
  const deduped = deduplicateFinalizedTranscripts(transcripts);
  const requireFinalized = options.requireFinalized !== false;

  const usable = requireFinalized ? deduped.filter((t) => t.finalized) : deduped;
  const learnerEntries = usable.filter((t) => t.role === 'user');
  const tutorEntries = usable.filter((t) => t.role === 'tutor');

  const learnerUtterances = learnerEntries.map((t) => t.text.trim()).filter(Boolean);
  const learnerWords = learnerUtterances.flatMap(extractWords);
  const tutorWords = tutorEntries.flatMap((t) => extractWords(t.text));

  const nonLatinTokens = learnerWords.filter((w) => NON_LATIN_LETTER_RE.test(w)).length;
  const latinTokens = learnerWords.filter((w) => LATIN_WORD_RE.test(w)).length;
  const multilingualOrNonLatinDetected =
    nonLatinTokens > 0 || learnerUtterances.some((u) => NON_LATIN_LETTER_RE.test(u));

  const fillerResult = analyzeFillerCandidates(learnerUtterances);

  let speakingRateWpm: number | null = null;
  let speakingRateReliable = false;
  let speakingRateNote: string | null = null;

  if (learnerSpeakingSeconds === null || !Number.isFinite(learnerSpeakingSeconds) || learnerSpeakingSeconds < 3) {
    speakingRateNote = 'Insufficient learner speaking duration (< 3s) for reliable speaking rate.';
  } else if (learnerWords.length < 3) {
    speakingRateNote = 'Insufficient finalized learner words (< 3 words) to compute speaking rate.';
  } else if (multilingualOrNonLatinDetected && latinTokens / Math.max(1, learnerWords.length) < 0.6) {
    speakingRateNote =
      'English speaking rate omitted because predominantly non-Latin / bilingual transcription cannot be segmented consistently as English WPM.';
  } else {
    const rawWpm = learnerWords.length / (learnerSpeakingSeconds / 60);
    speakingRateWpm = Math.round(rawWpm * 10) / 10;
    if (multilingualOrNonLatinDetected) {
      speakingRateReliable = false;
      speakingRateNote =
        'Mixed-language utterances detected; speaking rate reflects combined tokenized words across languages.';
    } else {
      speakingRateReliable = true;
    }
  }

  return {
    learnerTurns: learnerEntries.length,
    tutorTurns: tutorEntries.length,
    learnerWordCount: learnerWords.length,
    tutorWordCount: tutorWords.length,
    speakingRateWpm,
    speakingRateReliable,
    speakingRateNote,
    multilingualOrNonLatinDetected,
    definiteFillerCount: fillerResult.definiteCount,
    uncertainFillerCount: fillerResult.uncertainCount,
    fillerCandidates: fillerResult.details,
    finalizedTurnCount: usable.length,
  };
}
