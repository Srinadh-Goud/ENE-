import type { GrammarExerciseItem, GrammarTopicDefinition } from '../src/learning/types.ts';

export const GRAMMAR_TOPICS: GrammarTopicDefinition[];
export function normalizeGrammarAnswer(text: string): string;
export function getGrammarTopic(topicId: string): GrammarTopicDefinition;
export function gradeObjectiveExercise(
  exercise: GrammarExerciseItem,
  userAnswer: string,
  nativeLanguage?: string
): {
  correct: boolean;
  evaluatedBy: string;
  feedbackEnglish: string;
  feedbackNative: string | null;
  acceptedExamples: string[];
};
