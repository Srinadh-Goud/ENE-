import {
  DEFAULT_LEARNER_PROFILE,
  getTutorProfile,
  sanitizeLearnerProfile,
  sanitizeObservations,
  type LearnerProfile,
} from '../../shared/personalization.mjs';
import type { TranscriptEntry } from '../types/voice.ts';

export const LEARNER_MEMORY_STORAGE_KEY = 'ene2.learnerMemory.v1';
export const LEARNER_MEMORY_VERSION = 1;

export interface LearnerMemoryState {
  version: number;
  profile: LearnerProfile;
  observations: string[];
  updatedAt: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function createInitialMemoryState(): LearnerMemoryState {
  return {
    version: LEARNER_MEMORY_VERSION,
    profile: { ...DEFAULT_LEARNER_PROFILE },
    observations: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Load versioned learner preferences and genuine session observations from LocalStorage.
 * Never seeds fake progress or invented memories.
 */
export function loadLearnerMemory(storage: StorageLike | null = getDefaultStorage()): LearnerMemoryState {
  if (!storage) return createInitialMemoryState();
  try {
    const raw = storage.getItem(LEARNER_MEMORY_STORAGE_KEY);
    if (!raw) return createInitialMemoryState();
    const parsed = JSON.parse(raw) as Partial<LearnerMemoryState> | null;
    if (!parsed || parsed.version !== LEARNER_MEMORY_VERSION) {
      return createInitialMemoryState();
    }
    return {
      version: LEARNER_MEMORY_VERSION,
      profile: sanitizeLearnerProfile(parsed.profile),
      observations: sanitizeObservations(parsed.observations),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createInitialMemoryState();
  }
}

export function saveLearnerMemory(
  state: LearnerMemoryState,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  const normalized: LearnerMemoryState = {
    version: LEARNER_MEMORY_VERSION,
    profile: sanitizeLearnerProfile(state.profile),
    observations: sanitizeObservations(state.observations),
    updatedAt: new Date().toISOString(),
  };
  if (storage) {
    storage.setItem(LEARNER_MEMORY_STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function updateLearnerProfile(
  current: LearnerMemoryState,
  nextProfile: Partial<LearnerProfile>,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  return saveLearnerMemory(
    {
      ...current,
      profile: sanitizeLearnerProfile({ ...current.profile, ...nextProfile }),
    },
    storage
  );
}

/**
 * Derive a short, factual observation ONLY from actual learner utterances in an ended call.
 * Returns null if the user did not speak during the call.
 */
export function buildGenuineSessionObservation(
  transcripts: TranscriptEntry[],
  profile: LearnerProfile
): string | null {
  const userUtterances = transcripts
    .filter((entry) => entry.role === 'user' && entry.text.trim().length > 0)
    .map((entry) => entry.text.trim());

  if (userUtterances.length === 0) {
    return null;
  }

  const tutor = getTutorProfile(profile.tutorId);
  const sample = userUtterances.slice(0, 2).join(' / ').slice(0, 100);
  const dateLabel = new Date().toISOString().slice(0, 10);
  return `${dateLabel} with ${tutor.name} (${userUtterances.length} learner turns): "${sample}"`;
}

export function appendGenuineObservation(
  current: LearnerMemoryState,
  observation: string | null,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  if (!observation || !observation.trim()) return current;
  const nextObservations = sanitizeObservations([...current.observations, observation]);
  return saveLearnerMemory(
    {
      ...current,
      observations: nextObservations,
    },
    storage
  );
}

export function clearLearnerObservations(
  current: LearnerMemoryState,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  return saveLearnerMemory(
    {
      ...current,
      observations: [],
    },
    storage
  );
}

export function resetLearnerMemory(storage: StorageLike | null = getDefaultStorage()): LearnerMemoryState {
  if (storage) {
    storage.removeItem(LEARNER_MEMORY_STORAGE_KEY);
  }
  return createInitialMemoryState();
}
