import type { AppRoute } from '../src/types/navigation.ts';
import type { LearnerProfile } from './personalization.d.mts';

export type RoleplayCategoryId =
  | 'career'
  | 'academic'
  | 'everyday'
  | 'professional'
  | 'travel'
  | 'custom';

export type DifficultyLevelId = 'Beginner' | 'Intermediate' | 'Advanced';

export interface RoleplayScenario {
  id: string;
  category: RoleplayCategoryId;
  title: string;
  description: string;
  aiRoleTitle: string;
  defaultDifficulty: DifficultyLevelId;
  suggestedDurationMinutes: number;
  recommendedTutorId: string;
  learningObjective: string;
  objectives: string[];
  aiBehavioralGuidance: string;
  isCustom?: boolean;
}

export interface RoleplayRuntimeContext {
  scenarioId: string;
  category: string;
  title: string;
  aiRoleTitle: string;
  difficulty: DifficultyLevelId;
  suggestedDurationMinutes: number;
  learningObjective: string;
  objectives: string[];
  aiBehavioralGuidance: string;
  customScenarioDescription: string;
  isCustom: boolean;
}

export interface PathwayActivity {
  id: string;
  title: string;
  moduleRoute: AppRoute;
  targetId: string;
  kind: 'roleplay' | 'grammar' | 'vocabulary' | 'pronunciation' | 'bridge' | 'mistakes' | 'live';
}

export interface LearningPathway {
  id: string;
  title: string;
  description: string;
  targetLevelFit: DifficultyLevelId;
  activities: PathwayActivity[];
}

export interface AdaptiveRecommendationItem {
  id: string;
  slot: 'unfinished_activity' | 'grammar' | 'vocabulary' | 'speaking' | 'roleplay';
  type: PathwayActivity['kind'];
  targetId: string;
  route: AppRoute;
  title: string;
  reason: string;
  isPersonalized: boolean;
}

export const ROLEPLAY_CATEGORIES: Array<{ id: RoleplayCategoryId; label: string }>;
export const DIFFICULTY_LEVELS: Array<{ id: DifficultyLevelId; label: string; guidance: string }>;
export const ROLEPLAY_SCENARIOS: RoleplayScenario[];
export const LEARNING_PATHWAYS: LearningPathway[];

export function cleanRoleplayText(raw: unknown, maxLen?: number): string;
export function getRoleplayScenarioById(id: string, customScenarios?: RoleplayScenario[]): RoleplayScenario | null;
export function getDifficultyConfig(difficultyId: string): { id: DifficultyLevelId; label: string; guidance: string };
export function getPathwayById(pathwayId: string | null | undefined): LearningPathway | null;

export function validateCustomRoleplayScenario(raw: unknown):
  | { valid: true; scenario: RoleplayScenario }
  | { valid: false; error: string };

export function sanitizeRoleplayContext(raw: unknown): RoleplayRuntimeContext | null;

export function evaluateDifficultyRecommendation(params: {
  currentDifficulty?: DifficultyLevelId;
  roleplaySessions?: Array<{ durationSeconds: number }>;
  exerciseAttempts?: Array<{ correct: boolean }>;
  mistakes?: Array<{ status: string }>;
}): {
  sufficientEvidence: boolean;
  recommendedDifficulty: DifficultyLevelId;
  reason: string;
  evidenceSummary: string;
};

export function buildAdaptiveRecommendations(params: {
  profile?: Partial<LearnerProfile>;
  sessions?: unknown[];
  learningMemory?: unknown;
  practiceMemory?: unknown;
  adaptiveMemory?: unknown;
  nowMs?: number;
}): AdaptiveRecommendationItem[];
