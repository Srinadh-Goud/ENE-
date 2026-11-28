import type { RoleplayScenario } from '../../shared/roleplayAndAdaptive.d.mts';
import type {
  E5AdaptiveMemoryState,
  RoleplaySessionRecord,
  UnfinishedActivityPointer,
} from './types.ts';

export const E5_ADAPTIVE_STORAGE_KEY = 'ene2.e5AdaptiveRoleplay.v1';

export function createInitialE5AdaptiveState(): E5AdaptiveMemoryState {
  return {
    version: 1,
    selectedPathwayId: null,
    completedActivityIds: [],
    unfinishedActivity: null,
    difficultyOverride: null,
    dismissedRecommendationIds: [],
    customScenarios: [],
    roleplaySessions: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadE5AdaptiveState(): E5AdaptiveMemoryState {
  try {
    const raw = localStorage.getItem(E5_ADAPTIVE_STORAGE_KEY);
    if (!raw) return createInitialE5AdaptiveState();
    const parsed = JSON.parse(raw) as Partial<E5AdaptiveMemoryState>;
    return {
      version: 1,
      selectedPathwayId: typeof parsed.selectedPathwayId === 'string' ? parsed.selectedPathwayId : null,
      completedActivityIds: Array.isArray(parsed.completedActivityIds)
        ? parsed.completedActivityIds.slice(0, 60)
        : [],
      unfinishedActivity: parsed.unfinishedActivity ?? null,
      difficultyOverride:
        parsed.difficultyOverride === 'Beginner' ||
        parsed.difficultyOverride === 'Intermediate' ||
        parsed.difficultyOverride === 'Advanced'
          ? parsed.difficultyOverride
          : null,
      dismissedRecommendationIds: Array.isArray(parsed.dismissedRecommendationIds)
        ? parsed.dismissedRecommendationIds.slice(-40)
        : [],
      customScenarios: Array.isArray(parsed.customScenarios) ? parsed.customScenarios.slice(0, 30) : [],
      roleplaySessions: Array.isArray(parsed.roleplaySessions) ? parsed.roleplaySessions.slice(0, 40) : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return createInitialE5AdaptiveState();
  }
}

export function saveE5AdaptiveState(state: E5AdaptiveMemoryState): void {
  try {
    localStorage.setItem(
      E5_ADAPTIVE_STORAGE_KEY,
      JSON.stringify({
        ...state,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota exceptions
  }
}

export function clearE5AdaptiveStorage(): void {
  try {
    localStorage.removeItem(E5_ADAPTIVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function upsertRoleplaySessionRecord(
  state: E5AdaptiveMemoryState,
  record: RoleplaySessionRecord
): E5AdaptiveMemoryState {
  const withoutDuplicate = state.roleplaySessions.filter((s) => s.id !== record.id);
  return {
    ...state,
    roleplaySessions: [record, ...withoutDuplicate].slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
}

export function attachFeedbackToRoleplaySession(
  state: E5AdaptiveMemoryState,
  sessionId: string,
  feedback: RoleplaySessionRecord['feedback']
): E5AdaptiveMemoryState {
  const hasMatch = state.roleplaySessions.some((s) => s.id === sessionId);
  if (!hasMatch || !feedback) return state;
  return {
    ...state,
    roleplaySessions: state.roleplaySessions.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            feedback,
            feedbackAvailable: feedback.analysisStatus === 'completed',
          }
        : s
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function addCustomRoleplayScenario(
  state: E5AdaptiveMemoryState,
  scenario: RoleplayScenario
): E5AdaptiveMemoryState {
  const deduped = state.customScenarios.filter((s) => s.id !== scenario.id);
  return {
    ...state,
    customScenarios: [scenario, ...deduped].slice(0, 30),
    updatedAt: new Date().toISOString(),
  };
}

export function toggleActivityCompletion(
  state: E5AdaptiveMemoryState,
  activityId: string
): E5AdaptiveMemoryState {
  const exists = state.completedActivityIds.includes(activityId);
  const completedActivityIds = exists
    ? state.completedActivityIds.filter((id) => id !== activityId)
    : [...state.completedActivityIds, activityId].slice(0, 60);

  const unfinishedActivity =
    !exists && state.unfinishedActivity?.activityId === activityId ? null : state.unfinishedActivity;

  return {
    ...state,
    completedActivityIds,
    unfinishedActivity,
    updatedAt: new Date().toISOString(),
  };
}

export function setUnfinishedActivity(
  state: E5AdaptiveMemoryState,
  pointer: UnfinishedActivityPointer | null
): E5AdaptiveMemoryState {
  return {
    ...state,
    unfinishedActivity: pointer,
    updatedAt: new Date().toISOString(),
  };
}
