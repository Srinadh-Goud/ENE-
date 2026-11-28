import type { SessionFeedbackRecord } from '../src/feedback/types.ts';
import type {
  AdaptiveTutorMemorySummary,
  GrammarPracticeAttemptRecord,
  LearningMemoryState,
  LearningRecommendationItem,
  VocabLearningStatus,
  VocabReviewOutcome,
  VocabularyVaultItem,
} from '../src/learning/types.ts';
import type { LearnerProfile } from './personalization.mjs';

export const LEARNING_MEMORY_VERSION: number;
export const VOCAB_CATEGORIES: string[];

export function normalizeVocabKey(wordOrExpression: string, meaningHint?: string): string;
export function createInitialLearningMemoryState(): LearningMemoryState;
export function getEffectiveVocabularyStatus(
  record: VocabularyVaultItem,
  nowMs?: number
): VocabLearningStatus;
export function scheduleVocabularyReview(
  record: VocabularyVaultItem,
  outcome: VocabReviewOutcome,
  nowMs?: number
): VocabularyVaultItem;
export function upsertVocabularyRecord(
  currentList: VocabularyVaultItem[],
  incoming: {
    wordOrExpression: string;
    simpleMeaning: string;
    partOfSpeech?: string;
    naturalExample?: string;
    nativeLanguageMeaning?: string | null;
    usageExplanation?: string;
    category?: string;
    sourceType?: 'used_by_learner' | 'recommended_upgrade' | 'manual';
    sourceSessionId?: string | null;
    proficiencyFit?: string;
    dateAdded?: string;
    id?: string;
  },
  nowIso?: string
): VocabularyVaultItem[];
export function searchAndFilterVocabulary(
  list: VocabularyVaultItem[],
  filters?: { query?: string; category?: string; status?: string; source?: string },
  nowMs?: number
): VocabularyVaultItem[];
export function ingestPhaseE2FeedbackIntoLearningMemory(
  currentState: LearningMemoryState,
  feedback: SessionFeedbackRecord | null | undefined,
  options?: { educationalMemoryConsent?: boolean; transcriptConsent?: boolean }
): LearningMemoryState;
export function recordGrammarPracticeAttempt(
  currentState: LearningMemoryState,
  attempt: Partial<GrammarPracticeAttemptRecord> & { topicId: string; exerciseType: string; prompt: string; correct: boolean }
): LearningMemoryState;
export function buildLearningRecommendations(
  learningState: LearningMemoryState,
  profile?: Partial<LearnerProfile>,
  nowMs?: number
): LearningRecommendationItem[];
export function buildAdaptiveTutorMemorySummary(
  learningState: LearningMemoryState | null | undefined,
  options?: { educationalMemoryConsent?: boolean }
): AdaptiveTutorMemorySummary | null;
