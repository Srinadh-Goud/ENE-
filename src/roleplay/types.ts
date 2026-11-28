import type { DifficultyLevelId, RoleplayScenario } from '../../shared/roleplayAndAdaptive.d.mts';
import type { InteractionModality, SessionAnalyticsRecord } from '../analytics/types.ts';
import type { SessionFeedbackRecord } from '../feedback/types.ts';

export interface RoleplaySessionRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  category: string;
  difficulty: DifficultyLevelId;
  interactionModality: InteractionModality;
  durationSeconds: number;
  objectives: string[];
  feedbackAvailable: boolean;
  feedback?: SessionFeedbackRecord | null;
  analytics?: SessionAnalyticsRecord | null;
  completedAt: string;
  cloudSynced?: boolean;
}

export interface UnfinishedActivityPointer {
  pathwayId: string | null;
  activityId: string;
  title: string;
  route: string;
  targetId: string;
  startedAt: string;
}

export interface E5AdaptiveMemoryState {
  version: number;
  selectedPathwayId: string | null;
  completedActivityIds: string[];
  unfinishedActivity: UnfinishedActivityPointer | null;
  difficultyOverride: DifficultyLevelId | null;
  dismissedRecommendationIds: string[];
  customScenarios: RoleplayScenario[];
  roleplaySessions: RoleplaySessionRecord[];
  updatedAt: string;
}
