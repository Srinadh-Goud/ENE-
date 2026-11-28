import type { RoleplayRuntimeContext } from './roleplayAndAdaptive.d.mts';

export type NativeLanguage = 'Telugu' | 'Tamil' | 'Hindi' | 'Kannada' | 'Malayalam' | 'English';

export type EnglishLevelId = 'Beginner' | 'Intermediate' | 'Advanced';

export type CorrectionModeId = 'conversation_first' | 'balanced' | 'intensive';

export type TutorId = 'maya' | 'anand' | 'alex' | 'sofia';
export type BilingualModeId = 'native_supported' | 'balanced_bilingual' | 'english_immersion';

export interface LearnerProfile {
  learnerName: string;
  nativeLanguage: NativeLanguage;
  englishLevel: EnglishLevelId;
  confidenceLevel: string;
  learningGoal: string;
  interests: string;
  correctionMode: CorrectionModeId;
  bilingualMode?: BilingualModeId;
  tutorId: TutorId;
}

export interface TutorProfile {
  id: TutorId;
  name: string;
  title: string;
  personality: string;
  teachingStyle: string;
  specialization: string;
  avatarPath: string;
  description: string;
  voiceName: string;
  styleGuidance: string;
}

export interface EnglishLevelConfig {
  id: EnglishLevelId;
  label: string;
  guidance: string;
}

export interface CorrectionModeConfig {
  id: CorrectionModeId;
  label: string;
  description: string;
  guidance: string;
}

export interface PersonalizationPayload {
  profile: LearnerProfile;
  observations: string[];
  educationalMemory?: {
    focusGrammarAreas: string[];
    practiceVocabulary: string[];
    recentImprovements: string[];
  } | null;
  roleplayContext?: RoleplayRuntimeContext | null;
  adaptiveContext?: {
    activePathwayTitle?: string | null;
    currentObjective?: string | null;
  } | null;
}

export const NATIVE_LANGUAGES: NativeLanguage[];
export const ENGLISH_LEVELS: EnglishLevelConfig[];
export const CORRECTION_MODES: CorrectionModeConfig[];
export const TUTOR_PROFILES: TutorProfile[];
export const CONFIDENCE_LEVELS: string[];
export const LEARNING_GOAL_PRESETS: string[];
export const DEFAULT_LEARNER_PROFILE: LearnerProfile;

export function getTutorProfile(tutorId: TutorId | string): TutorProfile;
export function getEnglishLevelConfig(levelId: EnglishLevelId | string): EnglishLevelConfig;
export function getCorrectionModeConfig(modeId: CorrectionModeId | string): CorrectionModeConfig;
export function sanitizeLearnerProfile(rawProfile: Partial<LearnerProfile> | unknown): LearnerProfile;
export function sanitizeObservations(rawObservations: unknown): string[];
export function buildTutorSystemInstruction(
  rawProfile: Partial<LearnerProfile> | unknown,
  rawObservations?: string[],
  rawEducationalMemory?: PersonalizationPayload['educationalMemory'],
  rawRoleplayContext?: PersonalizationPayload['roleplayContext'],
  rawAdaptiveContext?: PersonalizationPayload['adaptiveContext']
): string;
export function buildGreetingPrompt(
  rawProfile: Partial<LearnerProfile> | unknown,
  rawRoleplayContext?: PersonalizationPayload['roleplayContext']
): string;
