import type { SessionAnalyticsRecord } from '../analytics/types.ts';
import type { AlignmentResult, BilingualModeConfig } from '../../shared/pronunciationAndBridge.d.mts';

export type BilingualModeId = BilingualModeConfig['id'];

export interface BridgeVocabularyItem {
  wordOrExpression: string;
  simpleMeaning: string;
  naturalExample: string;
  nativeMeaning: string | null;
  appropriateUsage: string;
}

export interface NativeBridgeTranslationResult {
  id: string;
  status: 'completed' | 'clarification_needed' | 'provider_unavailable' | 'rate_limited' | 'timeout' | 'invalid_response';
  unavailableReason: string | null;
  model: string | null;
  sourceLanguage: string;
  bilingualMode: BilingualModeId;
  inputModality: 'text' | 'voice';
  originalExpression: string;
  clarificationQuestion: string | null;
  simpleEnglish: string | null;
  naturalEnglish: string | null;
  professionalEnglish: string | null;
  acceptedAlternatives: string[];
  importantVocabulary: BridgeVocabularyItem[];
  structureExplanation: string | null;
  nativeExplanation: string | null;
  createdAt: string;
}

export interface BridgePracticeHistoryRecord {
  id: string;
  sourceLanguage: string;
  bilingualMode: BilingualModeId;
  inputModality: 'text' | 'voice';
  originalExpression: string | null;
  naturalEnglish: string;
  recognizedAttempt: string | null;
  semanticMatch: boolean | null;
  practicedAt: string;
  analyticsDurationSeconds: number | null;
  cloudSynced?: boolean;
}

export interface PronunciationAttemptRecord {
  id: string;
  targetText: string;
  category: string;
  recognizedTranscript: string | null;
  alignment: AlignmentResult | null;
  recognitionAvailable: boolean;
  assessmentMethod: 'recognition_word_alignment';
  attemptDurationSeconds: number;
  speakingDurationSeconds: number | null;
  pitchSummary: {
    pitchMeanHz: number | null;
    pitchQuality: string;
  } | null;
  analyticsSnapshot: SessionAnalyticsRecord | null;
  practicedAt: string;
  cloudSynced?: boolean;
}

export interface E4PracticeMemoryState {
  version: number;
  bridgeHistory: BridgePracticeHistoryRecord[];
  pronunciationHistory: PronunciationAttemptRecord[];
  recognitionMismatches: Array<{
    word: string;
    count: number;
    lastSeenAt: string;
    note: string;
  }>;
  updatedAt: string;
}
