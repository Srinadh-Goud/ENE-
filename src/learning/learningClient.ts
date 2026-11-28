import { apiUrl } from '../lib/runtimeConfig.ts';
import type { GrammarExerciseItem } from './types.ts';

export async function generatePersonalizedGrammarExercises(params: {
  topicId: string;
  englishLevel: string;
  nativeLanguage: string;
  mistakeExamples?: Array<{ originalSentence: string; correctedSentence: string }>;
  vocabularyWords?: string[];
  accessToken?: string | null;
}): Promise<{
  source: 'ai_personalized' | 'curriculum_fallback';
  model?: string;
  providerStatus: string;
  exercises: GrammarExerciseItem[];
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/learning/exercises/generate'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      topicId: params.topicId,
      englishLevel: params.englishLevel,
      nativeLanguage: params.nativeLanguage,
      mistakeExamples: params.mistakeExamples ?? [],
      vocabularyWords: params.vocabularyWords ?? [],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to generate exercises (${res.status})`);
  }
  return data;
}

export async function evaluateWrittenGrammarResponse(params: {
  topicId: string;
  promptText: string;
  userResponse: string;
  englishLevel: string;
  nativeLanguage: string;
  accessToken?: string | null;
}): Promise<{
  evaluatedBy: string;
  available: boolean;
  providerStatus?: string;
  isGrammaticallyAcceptable: boolean;
  improvedVersion: string;
  explanationEnglish: string;
  explanationNative: string | null;
  encouragement: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/learning/exercises/evaluate'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      topicId: params.topicId,
      promptText: params.promptText,
      userResponse: params.userResponse,
      englishLevel: params.englishLevel,
      nativeLanguage: params.nativeLanguage,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Evaluation request failed (${res.status})`);
  }
  return data;
}
