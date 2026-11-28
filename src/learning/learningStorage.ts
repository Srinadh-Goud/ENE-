import {
  LEARNING_MEMORY_VERSION,
  createInitialLearningMemoryState,
} from '../../shared/learningMemory.mjs';
import type { StorageLike } from '../storage/learnerMemory.ts';
import type { LearningMemoryState } from './types.ts';

export const LEARNING_MEMORY_STORAGE_KEY = 'ene2.learningMemory.v1';

function getDefaultStorage(): StorageLike | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadLocalLearningMemory(
  storage: StorageLike | null = getDefaultStorage()
): LearningMemoryState {
  if (!storage) return createInitialLearningMemoryState() as LearningMemoryState;
  try {
    const raw = storage.getItem(LEARNING_MEMORY_STORAGE_KEY);
    if (!raw) return createInitialLearningMemoryState() as LearningMemoryState;
    const parsed = JSON.parse(raw) as Partial<LearningMemoryState> | null;
    if (!parsed || parsed.version !== LEARNING_MEMORY_VERSION) {
      return createInitialLearningMemoryState() as LearningMemoryState;
    }
    return {
      version: LEARNING_MEMORY_VERSION,
      vocabulary: Array.isArray(parsed.vocabulary) ? parsed.vocabulary : [],
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
      exerciseAttempts: Array.isArray(parsed.exerciseAttempts) ? parsed.exerciseAttempts : [],
      processedSessionIds: Array.isArray(parsed.processedSessionIds)
        ? parsed.processedSessionIds
        : [],
      dismissedRecommendationIds: Array.isArray(parsed.dismissedRecommendationIds)
        ? parsed.dismissedRecommendationIds
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createInitialLearningMemoryState() as LearningMemoryState;
  }
}

export function saveLocalLearningMemory(
  state: LearningMemoryState,
  storage: StorageLike | null = getDefaultStorage()
): LearningMemoryState {
  const normalized: LearningMemoryState = {
    version: LEARNING_MEMORY_VERSION,
    vocabulary: Array.isArray(state.vocabulary) ? state.vocabulary.slice(0, 200) : [],
    mistakes: Array.isArray(state.mistakes) ? state.mistakes.slice(0, 50) : [],
    exerciseAttempts: Array.isArray(state.exerciseAttempts)
      ? state.exerciseAttempts.slice(0, 60)
      : [],
    processedSessionIds: Array.isArray(state.processedSessionIds)
      ? state.processedSessionIds.slice(-100)
      : [],
    dismissedRecommendationIds: Array.isArray(state.dismissedRecommendationIds)
      ? state.dismissedRecommendationIds.slice(-50)
      : [],
    updatedAt: new Date().toISOString(),
  };
  if (storage) {
    storage.setItem(LEARNING_MEMORY_STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function clearLocalLearningMemory(
  storage: StorageLike | null = getDefaultStorage()
): LearningMemoryState {
  if (storage) {
    storage.removeItem(LEARNING_MEMORY_STORAGE_KEY);
  }
  return createInitialLearningMemoryState() as LearningMemoryState;
}
