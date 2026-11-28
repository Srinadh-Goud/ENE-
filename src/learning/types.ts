import type { GrammarErrorCategory } from '../feedback/types.ts';

export type ExerciseType =
  | 'fill_blank'
  | 'multiple_choice'
  | 'sentence_correction'
  | 'sentence_formation'
  | 'written_response';

export interface GrammarExerciseItem {
  id: string;
  topicId: string;
  type: ExerciseType;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  prompt: string;
  options?: string[];
  expectedAnswer?: string;
  acceptedAnswers?: string[];
  explanationEnglish: string;
  explanationNativeByLang?: Record<string, string>;
  personalizedFromExample?: string;
}

export interface GrammarTopicDefinition {
  id: GrammarErrorCategory | 'modal_verbs' | 'question_formation';
  title: string;
  shortDescription: string;
  explanationByLevel: Record<'Beginner' | 'Intermediate' | 'Advanced', string>;
  comparisons: Array<{ incorrect: string; correct: string; note: string }>;
  examples: string[];
  nativeTips: Record<string, string>;
  exercises: GrammarExerciseItem[];
}

export type VocabLearningStatus = 'new' | 'learning' | 'due' | 'practiced';
export type VocabReviewOutcome = 'easy' | 'difficult' | 'forgotten';

export interface VocabularyRevisionEntry {
  reviewedAt: string;
  outcome: VocabReviewOutcome;
  nextIntervalDays: number;
}

export interface VocabularyVaultItem {
  id: string;
  wordOrExpression: string;
  meaningKey: string;
  simpleMeaning: string;
  partOfSpeech: string;
  naturalExample: string;
  nativeLanguageMeaning: string | null;
  usageExplanation: string;
  category: 'everyday' | 'workplace' | 'academic' | 'connector' | 'manual';
  sourceType: 'used_by_learner' | 'recommended_upgrade' | 'manual';
  sourceSessionId: string | null;
  proficiencyFit: string;
  dateAdded: string;
  learningStatus: VocabLearningStatus;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lastReviewedAt: string | null;
  nextReviewAt: string;
  revisionHistory: VocabularyRevisionEntry[];
}

export interface MistakeExampleItem {
  originalSentence: string;
  correctedSentence: string;
  explanationEnglish: string;
  explanationNative: string | null;
  sessionId: string;
}

export interface MistakeMemoryItem {
  id: string;
  conceptKey: string;
  category: string;
  topicId: string;
  grammarConcept: string;
  occurrenceCount: number;
  firstObservedAt: string;
  lastObservedAt: string;
  sourceSessionIds: string[];
  examples: MistakeExampleItem[];
  practiceAttempts: number;
  successfulCorrections: number;
  status: 'isolated' | 'recurring' | 'improving' | 'stabilized';
}

export interface GrammarPracticeAttemptRecord {
  id: string;
  topicId: string;
  exerciseType: string;
  prompt: string;
  correct: boolean;
  attemptedAt: string;
}

export interface LearningRecommendationItem {
  id: string;
  type: 'grammar' | 'vocabulary';
  targetId: string;
  title: string;
  reason: string;
  personalized: boolean;
  route: 'grammar' | 'vocabulary';
}

export interface AdaptiveTutorMemorySummary {
  focusGrammarAreas: string[];
  practiceVocabulary: string[];
  recentImprovements: string[];
}

export interface LearningMemoryState {
  version: number;
  vocabulary: VocabularyVaultItem[];
  mistakes: MistakeMemoryItem[];
  exerciseAttempts: GrammarPracticeAttemptRecord[];
  processedSessionIds: string[];
  dismissedRecommendationIds: string[];
  updatedAt: string;
}
