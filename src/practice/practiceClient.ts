import { apiUrl } from '../lib/runtimeConfig.ts';
import type { BilingualModeId, NativeBridgeTranslationResult } from './types.ts';

export async function translateNativeThought(params: {
  sourceLanguage: string;
  inputText: string;
  inputModality: 'text' | 'voice';
  englishLevel: string;
  bilingualMode: BilingualModeId;
  accessToken?: string | null;
}): Promise<{
  status: 'ok' | string;
  error?: string;
  model?: string;
  result?: NativeBridgeTranslationResult;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/practice/bridge-translate'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sourceLanguage: params.sourceLanguage,
      inputText: params.inputText,
      inputModality: params.inputModality,
      englishLevel: params.englishLevel,
      bilingualMode: params.bilingualMode,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Translation failed (${res.status})`);
  }
  return data;
}

export async function evaluateBridgeSpeakingAttempt(params: {
  sourceLanguage: string;
  intendedMeaning: string;
  targetEnglish: string;
  acceptedAlternatives: string[];
  recognizedAttempt: string;
  bilingualMode: BilingualModeId;
  accessToken?: string | null;
}): Promise<{
  status: 'ok' | string;
  error?: string;
  evaluation?: {
    semanticallyEquivalent: boolean;
    matchQuality: 'strong_match' | 'understandable_variation' | 'needs_clarity';
    feedbackEnglish: string;
    feedbackNative: string | null;
    suggestedRefinement: string;
  };
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/practice/bridge-evaluate'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sourceLanguage: params.sourceLanguage,
      intendedMeaning: params.intendedMeaning,
      targetEnglish: params.targetEnglish,
      acceptedAlternatives: params.acceptedAlternatives,
      recognizedAttempt: params.recognizedAttempt,
      bilingualMode: params.bilingualMode,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Speaking check failed (${res.status})`);
  }
  return data;
}

export async function transcribePracticeAudio(params: {
  audioBase64Pcm16: string;
  sampleRate: number;
  mode: 'pronunciation' | 'bridge';
  expectedLanguage: string;
  expectedTargetText?: string;
  accessToken?: string | null;
}): Promise<{
  status: 'ok' | 'no_speech' | string;
  error?: string;
  transcript?: string;
  detectedLanguage?: string;
  uncertain?: boolean;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/practice/transcribe-audio'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      audioBase64Pcm16: params.audioBase64Pcm16,
      sampleRate: params.sampleRate,
      mode: params.mode,
      expectedLanguage: params.expectedLanguage,
      expectedTargetText: params.expectedTargetText ?? '',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Audio transcription failed (${res.status})`);
  }
  return data;
}
