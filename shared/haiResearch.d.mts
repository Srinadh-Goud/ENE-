export type ConditionOrderId = 'AB' | 'BA';
export type ResearchConditionId = 'non_ai' | 'ai';

export interface ResearchStudyConfig {
  studyVersion: string;
  taskVersion: string;
  practiceDurationMinutes: number;
  assessmentDurationMinutes: number;
  topicId: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  interactionModality: 'voice' | 'text' | 'video' | 'multimodal';
  requireAdult18Plus: boolean;
  requireInstitutionalApprovalNotice: boolean;
}

export interface ResearchAssessmentRubric {
  overallClarityRating: number | null;
  taskRelevanceNote: string;
  topicCoverageNote: string;
  logicalOrganizationNote: string;
  grammarObservation: string;
  vocabularyFitNote: string;
  factualAccuracyStatus: 'not_applicable' | 'not_assessed' | 'verified_from_context';
  ratedBy: 'ai' | 'human';
  reviewedAt: string;
}

export interface ResearchSpeakingAssessmentRecord {
  id: string;
  taskId: string;
  condition: ResearchConditionId;
  timing: 'pre' | 'post';
  modality: string;
  capturedAt: string;
  durationSeconds: number;
  transcript: string | null;
  speechMeasurements: {
    learnerSpeakingSeconds: number | null;
    meaningfulPauseCount: number | null;
    totalPauseDurationSeconds: number | null;
    averagePauseDurationSeconds: number | null;
    pauseFrequencyPerSpeakingMinute: number | null;
  };
  transcriptMeasurements: {
    learnerWordCount: number | null;
    speakingRateWpm: number | null;
    speakingRateReliable: boolean;
  };
  audioMeasurements: {
    pitchMeanHz: number | null;
    pitchStdDevHz: number | null;
    pitchQuality: string;
  };
  availability: string;
  rubric: ResearchAssessmentRubric | null;
}

export interface PostConditionQuestionnaire {
  easyToUse: number;
  instructionsClear: number;
  comfortableExpressing: number;
  practicedEffectively: number;
  understoodImprovements: number;
  useAgain: number;
  mostUseful?: string;
  difficulties?: string;
  improvements?: string;
  submittedAt: string;
}

export interface ResearchParticipantRecord {
  participantCode: string;
  studyVersion: string;
  taskVersion: string;
  conditionOrder: ConditionOrderId;
  lockedAt: string;
  interactionModality: ResearchStudyConfig['interactionModality'];
  consent: {
    consented: boolean;
    adultConfirmed: boolean;
    institutionalApprovalConfirmed: boolean;
    transcriptConsent: boolean;
    consentedAt: string;
  };
  conditionProgress: {
    nonAiPracticeSeconds: number | null;
    aiPracticeSeconds: number | null;
    aiFeaturesUsed: string[];
    currentStep: string;
  };
  assessments: ResearchSpeakingAssessmentRecord[];
  questionnaires: {
    preStudy?: Record<string, string>;
    postNonAi?: PostConditionQuestionnaire;
    postAi?: PostConditionQuestionnaire;
    finalComparative?: Record<string, string>;
  };
  protocolDeviations: Array<{ timestamp: string; note: string }>;
  withdrawn: boolean;
  withdrawnAt: string | null;
  completedAt: string | null;
}

export const STUDY_METHODOLOGY_VERSION: string;
export const DEFAULT_STUDY_CONFIG: ResearchStudyConfig;
export const INFORMED_CONSENT_DISCLOSURE: Record<string, string>;
export const NON_AI_BASELINE_UNITS: Record<string, {
  topicId: string;
  title: string;
  promptSummary: string;
  referenceSentences: string[];
  grammarNotes: Array<{ rule: string; wrong: string; right: string }>;
  vocabularyExamples: Array<{ term: string; meaning: string; example: string }>;
  selfPracticePrompts: string[];
  selfExercises: Array<{
    id: string;
    prompt: string;
    options: string[];
    expectedAnswer: string;
    explanation: string;
  }>;
}>;
export const STANDARDIZED_ASSESSMENT_TASKS: Record<
  'pre_non_ai' | 'post_non_ai' | 'pre_ai' | 'post_ai',
  { taskId: string; timing: 'pre' | 'post'; title: string; instruction: string }
>;
export const PRE_STUDY_QUESTIONS: Array<{ key: string; label: string; options: string[] }>;
export const POST_CONDITION_LIKERT_SCALE: Array<{ value: number; label: string }>;
export const POST_CONDITION_LIKERT_ITEMS: Array<{ key: string; prompt: string }>;
export const NEUTRAL_METHOD_CHOICES: string[];
export const RESEARCH_CODEBOOK: Array<{ column: string; description: string; unitOrScale: string }>;

export function generateStudyParticipantCode(rng?: () => number): string;
export function assignBalancedConditionOrder(existingParticipants?: Array<{ conditionOrder: string; withdrawn?: boolean }>): ConditionOrderId;
export function getBaselineUnit(topicId: string): (typeof NON_AI_BASELINE_UNITS)[string];
export function validatePreStudyResponses(raw: unknown): { valid: boolean; error?: string };
export function validatePostConditionQuestionnaire(raw: unknown): { valid: boolean; error?: string };
export function validateFinalComparativeQuestionnaire(raw: unknown): { valid: boolean; error?: string };
export function computeMetricDescriptiveStats(values: Array<number | null | undefined>): {
  n: number;
  mean: number | null;
  median: number | null;
  stdDev: number | null;
  min: number | null;
  max: number | null;
};
export function computeResearchStudyAnalytics(participants: ResearchParticipantRecord[]): any;
export function exportResearchStudyJson(participants: ResearchParticipantRecord[], config?: ResearchStudyConfig): string;
export function exportResearchStudyCsv(participants: ResearchParticipantRecord[], config?: ResearchStudyConfig): string;
