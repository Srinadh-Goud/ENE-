import {
  DEFAULT_LEARNER_PROFILE,
  getTutorProfile,
  sanitizeLearnerProfile,
  sanitizeObservations,
  type LearnerProfile,
  type TutorId,
} from '../../shared/personalization.mjs';
import type { SessionAnalyticsRecord } from '../analytics/types.ts';
import type { SessionFeedbackRecord } from '../feedback/types.ts';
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
  analytics?: SessionAnalyticsRecord | null;
  analyticsCloudSynced?: boolean;
  feedback?: SessionFeedbackRecord | null;
  feedbackCloudSynced?: boolean;
  roleplayContext?: {
    scenarioId: string;
    scenarioTitle: string;
    category: string;
    difficulty: string;
    objectives?: string[];
  } | null;
}

export interface LearnerMemoryState {
  version: number;
  profile: LearnerProfile;
  observations: string[];
  onboardingCompleted: boolean;
  transcriptConsent: boolean;
  analyticsConsent: boolean;
  feedbackConsent: boolean;
  educationalMemoryConsent: boolean;
  studyConsent: boolean;
  participantId: string;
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

export function generatePseudonymousParticipantId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `P-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  }
  return `P-${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
}

function sanitizeParticipantId(raw: unknown): string {
  if (typeof raw === 'string' && /^P-[A-Z0-9]{6,16}$/.test(raw.trim())) {
    return raw.trim();
  }
  return generatePseudonymousParticipantId();
}

export function createInitialMemoryState(): LearnerMemoryState {
  return {
    version: LEARNER_MEMORY_VERSION,
    profile: { ...DEFAULT_LEARNER_PROFILE },
    observations: [],
    onboardingCompleted: false,
    transcriptConsent: true,
    analyticsConsent: true,
    feedbackConsent: true,
    educationalMemoryConsent: true,
    studyConsent: false,
    participantId: generatePseudonymousParticipantId(),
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
    const sanitizedAnalytics =
      obj.analytics &&
      typeof obj.analytics === 'object' &&
      typeof (obj.analytics as SessionAnalyticsRecord).analyticsSchemaVersion === 'number'
        ? (obj.analytics as SessionAnalyticsRecord)
        : null;

    const sanitizedFeedback =
      obj.feedback &&
      typeof obj.feedback === 'object' &&
      typeof (obj.feedback as SessionFeedbackRecord).feedbackSchemaVersion === 'number'
        ? (obj.feedback as SessionFeedbackRecord)
        : null;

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
      analytics: sanitizedAnalytics,
      analyticsCloudSynced: Boolean(obj.analyticsCloudSynced),
      feedback: sanitizedFeedback,
      feedbackCloudSynced: Boolean(obj.feedbackCloudSynced),
      roleplayContext:
        obj.roleplayContext && typeof obj.roleplayContext === 'object'
          ? {
              scenarioId: String(obj.roleplayContext.scenarioId || ''),
              scenarioTitle: String(obj.roleplayContext.scenarioTitle || ''),
              category: String(obj.roleplayContext.category || 'everyday'),
              difficulty: String(obj.roleplayContext.difficulty || 'Intermediate'),
              objectives: Array.isArray(obj.roleplayContext.objectives)
                ? obj.roleplayContext.objectives.map((o) => String(o)).slice(0, 6)
                : [],
            }
          : null,
    });
  }
  return valid.slice(0, MAX_STORED_SESSIONS);
}

/**
 * Load versioned learner preferences, genuine session history, and consent flags.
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
      analyticsConsent: parsed.analyticsConsent !== false,
      feedbackConsent: parsed.feedbackConsent !== false,
      educationalMemoryConsent: parsed.educationalMemoryConsent !== false,
      studyConsent: Boolean(parsed.studyConsent),
      participantId: sanitizeParticipantId(parsed.participantId),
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
    analyticsConsent: state.analyticsConsent !== false,
    feedbackConsent: state.feedbackConsent !== false,
    educationalMemoryConsent: state.educationalMemoryConsent !== false,
    studyConsent: Boolean(state.studyConsent),
    participantId: sanitizeParticipantId(state.participantId),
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
 * Returns null if the user did not speak or withheld transcript consent.
 */
export function buildGenuineSessionObservation(
  transcripts: TranscriptEntry[],
  profile: LearnerProfile,
  transcriptConsent = true
): string | null {
  if (!transcriptConsent) {
    return null;
  }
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
  if (!current.transcriptConsent || !observation || !observation.trim()) {
    return current;
  }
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
 * Record a real completed or errored voice session.
 * Respects transcriptConsent: when false, persists metadata only and omits transcripts.
 */
export function recordCompletedSession(
  current: LearnerMemoryState,
  params: {
    startedAtMs: number;
    endedAtMs: number;
    profile: LearnerProfile;
    transcripts: TranscriptEntry[];
    status: 'completed' | 'error';
    analytics?: SessionAnalyticsRecord | null;
    analyticsCloudSynced?: boolean;
    roleplayContext?: RecordedSession['roleplayContext'];
  },
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  const durationSeconds = Math.max(0, Math.round((params.endedAtMs - params.startedAtMs) / 1000));
  if (params.transcripts.length === 0 && durationSeconds < 2) {
    return current;
  }
  const tutor = getTutorProfile(params.profile.tutorId);
  const storedTranscripts = current.transcriptConsent
    ? params.transcripts.map((t) => ({ ...t }))
    : [];
  const storedAnalytics =
    current.analyticsConsent !== false && params.analytics ? params.analytics : null;
  const session: RecordedSession = {
    id: `sess-${params.startedAtMs}`,
    startedAt: new Date(params.startedAtMs).toISOString(),
    endedAt: new Date(params.endedAtMs).toISOString(),
    durationSeconds,
    tutorId: tutor.id,
    tutorName: tutor.name,
    status: params.status,
    transcripts: storedTranscripts,
    analytics: storedAnalytics,
    analyticsCloudSynced: Boolean(params.analyticsCloudSynced),
    roleplayContext: params.roleplayContext ?? null,
  };
  return saveLearnerMemory(
    {
      ...current,
      sessions: [session, ...current.sessions].slice(0, MAX_STORED_SESSIONS),
    },
    storage
  );
}

export function attachFeedbackToSession(
  current: LearnerMemoryState,
  sessionId: string,
  feedback: SessionFeedbackRecord | null,
  feedbackCloudSynced = false,
  storage: StorageLike | null = getDefaultStorage()
): LearnerMemoryState {
  if (!feedback || current.feedbackConsent === false || current.transcriptConsent === false) {
    return current;
  }
  const nextSessions = current.sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          feedback,
          feedbackCloudSynced: Boolean(feedbackCloudSynced),
        }
      : s
  );
  return saveLearnerMemory(
    {
      ...current,
      sessions: nextSessions,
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

/**
 * Export pseudonymous HAI study metrics excluding learner names, email addresses,
 * raw transcripts, and personal observations.
 */
export function exportStudyDataJson(
  state: LearnerMemoryState,
  adaptiveSummary?: {
    selectedPathwayId?: string | null;
    completedActivitiesCount?: number;
    completedRoleplaysCount?: number;
    difficultyOverride?: string | null;
  }
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      studySchemaVersion: 3,
      participantId: state.participantId,
      studyConsent: Boolean(state.studyConsent),
      nativeLanguage: state.profile.nativeLanguage,
      englishLevel: state.profile.englishLevel,
      correctionMode: state.profile.correctionMode,
      preferredTutorId: state.profile.tutorId,
      adaptiveLearningSummary: adaptiveSummary ?? null,
      sessions: state.sessions.map((s) => ({
        sessionId: s.id,
        startedAt: s.startedAt,
        durationSeconds: s.durationSeconds,
        tutorId: s.tutorId,
        status: s.status,
        recordedTurnCount: s.transcripts.length,
        roleplayMetadata: s.roleplayContext
          ? {
              scenarioId: s.roleplayContext.scenarioId,
              category: s.roleplayContext.category,
              difficulty: s.roleplayContext.difficulty,
              objectiveCount: s.roleplayContext.objectives?.length ?? 0,
            }
          : null,
        analytics: s.analytics
          ? {
              analyticsSchemaVersion: s.analytics.analyticsSchemaVersion,
              interactionMode: s.analytics.interactionMode,
              speechMeasurements: s.analytics.speechMeasurements,
              transcriptMeasurements: {
                learnerWordCount: s.analytics.transcriptMeasurements.learnerWordCount,
                tutorWordCount: s.analytics.transcriptMeasurements.tutorWordCount,
                speakingRateWpm: s.analytics.transcriptMeasurements.speakingRateWpm,
                speakingRateReliable: s.analytics.transcriptMeasurements.speakingRateReliable,
                multilingualOrNonLatinDetected:
                  s.analytics.transcriptMeasurements.multilingualOrNonLatinDetected,
                definiteFillerCount: s.analytics.transcriptMeasurements.definiteFillerCount,
                uncertainFillerCount: s.analytics.transcriptMeasurements.uncertainFillerCount,
              },
              audioMeasurements: s.analytics.audioMeasurements,
              availability: s.analytics.availability,
            }
          : null,
        educationalFeedbackSummary: s.feedback
          ? {
              feedbackSchemaVersion: s.feedback.feedbackSchemaVersion,
              analysisStatus: s.feedback.analysisStatus,
              analysisModel: s.feedback.analysisModel,
              correctionModeUsed: s.feedback.correctionModeUsed,
              scenarioLabel: s.feedback.scenarioLabel,
              strengthCount: s.feedback.strengths.length,
              grammarCorrectionCategories: s.feedback.grammarCorrections.map((g) => ({
                category: g.category,
                distinction: g.distinction,
              })),
              naturalAlternativesCount: s.feedback.naturalAlternatives.length,
              vocabularyRecommendationsCount: s.feedback.vocabularyRecommendations.length,
              contentObservationStatuses: s.feedback.contentObservations.map((c) => ({
                observationType: c.observationType,
                factualVerificationStatus: c.factualVerificationStatus,
              })),
              improvementPriorityCount: s.feedback.improvementPriorities.length,
              recommendedExerciseCount: s.feedback.recommendedExercises.length,
              provenance: s.feedback.provenance,
            }
          : null,
      })),
    },
    null,
    2
  );
}
