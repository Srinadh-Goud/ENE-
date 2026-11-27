import {
  DEFAULT_LEARNER_PROFILE,
  getTutorProfile,
  sanitizeLearnerProfile,
  sanitizeObservations,
  type LearnerProfile,
  type TutorId,
} from '../../shared/personalization.mjs';
import type { TranscriptEntry } from '../types/voice.ts';

export const LEARNER_MEMORY_STORAGE_KEY = 'ene2.learnerMemory.v1';
export const LEARNER_MEMORY_VERSION = 1;
const MAX_STORED_SESSIONS = 25;

export interface RecordedSession {
  id: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  tutorId: TutorId;
  tutorName: string;
  status: 'completed' | 'error';
  transcripts: TranscriptEntry[];
}

export interface LearnerMemoryState {
  version: number;
  profile: LearnerProfile;
  observations: string[];
  onboardingCompleted: boolean;
  transcriptConsent: boolean;
  sessions: RecordedSession[];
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
    onboardingCompleted: false,
    transcriptConsent: true,
    sessions: [],
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeRecordedSessions(raw: unknown): RecordedSession[] {
  if (!Array.isArray(raw)) return [];
  const valid: RecordedSession[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<RecordedSession>;
    if (typeof obj.id !== 'string' || typeof obj.startedAt !== 'string' || typeof obj.endedAt !== 'string') {
      continue;
    }
    const tutor = getTutorProfile(obj.tutorId || 'maya');
    const transcripts = Array.isArray(obj.transcripts)
      ? obj.transcripts.filter(
          (t) =>
            t &&
            typeof t === 'object' &&
            typeof t.text === 'string' &&
            (t.role === 'user' || t.role === 'tutor')
        )
      : [];
    valid.push({
      id: obj.id,
      startedAt: obj.startedAt,
      endedAt: obj.endedAt,
      durationSeconds:
        typeof obj.durationSeconds === 'number' && Number.isFinite(obj.durationSeconds)
          ? Math.max(0, Math.round(obj.durationSeconds))
          : 0,
      tutorId: tutor.id,
      tutorName: typeof obj.tutorName === 'string' ? obj.tutorName : tutor.name,
      status: obj.status === 'error' ? 'error' : 'completed',
      transcripts,
    });
  }
  return valid.slice(0, MAX_STORED_SESSIONS);
}

/**
 * Load versioned learner preferences, genuine session history, and observations from LocalStorage.
 * Never seeds fake progress, sessions, or invented memories.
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
      onboardingCompleted: Boolean(parsed.onboardingCompleted),
      transcriptConsent: parsed.transcriptConsent !== false,
      sessions: sanitizeRecordedSessions(parsed.sessions),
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
    onboardingCompleted: Boolean(state.onboardingCompleted),
    transcriptConsent: state.transcriptConsent !== false,
    sessions: sanitizeRecordedSessions(state.sessions),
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

export function completeOnboarding(
  current: LearnerMemoryState,
  profilePatch?: Partial<LearnerProfile>,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  return saveLearnerMemory(
    {
      ...current,
      onboardingCompleted: true,
      profile: profilePatch ? sanitizeLearnerProfile({ ...current.profile, ...profilePatch }) : current.profile,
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

/**
 * Record a real completed or errored voice session when transcripts or active duration exist.
 */
export function recordCompletedSession(
  current: LearnerMemoryState,
  params: {
    startedAtMs: number;
    endedAtMs: number;
    profile: LearnerProfile;
    transcripts: TranscriptEntry[];
    status: 'completed' | 'error';
  },
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  const durationSeconds = Math.max(0, Math.round((params.endedAtMs - params.startedAtMs) / 1000));
  if (params.transcripts.length === 0 && durationSeconds < 2) {
    return current;
  }
  const tutor = getTutorProfile(params.profile.tutorId);
  const session: RecordedSession = {
    id: `sess-${params.startedAtMs}`,
    startedAt: new Date(params.startedAtMs).toISOString(),
    endedAt: new Date(params.endedAtMs).toISOString(),
    durationSeconds,
    tutorId: tutor.id,
    tutorName: tutor.name,
    status: params.status,
    transcripts: params.transcripts.map((t) => ({ ...t })),
  };
  return saveLearnerMemory(
    {
      ...current,
      sessions: [session, ...current.sessions].slice(0, MAX_STORED_SESSIONS),
    },
    storage
  );
}

export function deleteRecordedSession(
  current: LearnerMemoryState,
  sessionId: string,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  return saveLearnerMemory(
    {
      ...current,
      sessions: current.sessions.filter((s) => s.id !== sessionId),
    },
    storage
  );
}

export function clearRecordedSessions(
  current: LearnerMemoryState,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  return saveLearnerMemory(
    {
      ...current,
      sessions: [],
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

export function exportLearnerDataJson(state: LearnerMemoryState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      product: 'ENE 2.0 (Ee Nagaraniki Emaindi)',
      ...state,
    },
    null,
    2
  );
}
