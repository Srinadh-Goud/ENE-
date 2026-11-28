import {
  DEFAULT_STUDY_CONFIG,
  assignBalancedConditionOrder,
  generateStudyParticipantCode,
  type ResearchParticipantRecord,
  type ResearchStudyConfig,
} from '../../shared/haiResearch.mjs';

export const E7_RESEARCH_STORAGE_KEY = 'ene2.e7ResearchLab.v1';

export interface LocalResearchLabStore {
  version: number;
  config: ResearchStudyConfig;
  activeParticipantCode: string | null;
  participants: ResearchParticipantRecord[];
  updatedAt: string;
}

export function createInitialResearchLabStore(): LocalResearchLabStore {
  return {
    version: 1,
    config: { ...DEFAULT_STUDY_CONFIG },
    activeParticipantCode: null,
    participants: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadResearchLabStore(): LocalResearchLabStore {
  try {
    const raw = localStorage.getItem(E7_RESEARCH_STORAGE_KEY);
    if (!raw) return createInitialResearchLabStore();
    const parsed = JSON.parse(raw) as Partial<LocalResearchLabStore>;
    return {
      version: 1,
      config: { ...DEFAULT_STUDY_CONFIG, ...(parsed.config || {}) },
      activeParticipantCode: parsed.activeParticipantCode ?? null,
      participants: Array.isArray(parsed.participants) ? parsed.participants : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return createInitialResearchLabStore();
  }
}

export function saveResearchLabStore(store: LocalResearchLabStore): void {
  try {
    localStorage.setItem(
      E7_RESEARCH_STORAGE_KEY,
      JSON.stringify({
        ...store,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota exceptions
  }
}

export function clearResearchLabStorage(): void {
  try {
    localStorage.removeItem(E7_RESEARCH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function enrollStudyParticipant(
  store: LocalResearchLabStore,
  consent: {
    adultConfirmed: boolean;
    institutionalApprovalConfirmed: boolean;
    transcriptConsent: boolean;
  }
): LocalResearchLabStore {
  const existingActive = store.participants.find(
    (p) => p.participantCode === store.activeParticipantCode && !p.withdrawn
  );
  if (existingActive) return store;

  const participantCode = generateStudyParticipantCode();
  const conditionOrder = assignBalancedConditionOrder(store.participants);
  const nowIso = new Date().toISOString();

  const created: ResearchParticipantRecord = {
    participantCode,
    studyVersion: store.config.studyVersion,
    taskVersion: store.config.taskVersion,
    conditionOrder,
    lockedAt: nowIso,
    interactionModality: store.config.interactionModality,
    consent: {
      consented: true,
      adultConfirmed: consent.adultConfirmed,
      institutionalApprovalConfirmed: consent.institutionalApprovalConfirmed,
      transcriptConsent: consent.transcriptConsent,
      consentedAt: nowIso,
    },
    conditionProgress: {
      nonAiPracticeSeconds: null,
      aiPracticeSeconds: null,
      aiFeaturesUsed: [],
      currentStep: 'pre_study',
    },
    assessments: [],
    questionnaires: {},
    protocolDeviations: [],
    withdrawn: false,
    withdrawnAt: null,
    completedAt: null,
  };

  return {
    ...store,
    activeParticipantCode: participantCode,
    participants: [created, ...store.participants],
    updatedAt: nowIso,
  };
}

export function upsertParticipantInStore(
  store: LocalResearchLabStore,
  updated: ResearchParticipantRecord
): LocalResearchLabStore {
  const without = store.participants.filter((p) => p.participantCode !== updated.participantCode);
  return {
    ...store,
    participants: [updated, ...without],
    updatedAt: new Date().toISOString(),
  };
}
