import type { SessionAnalyticsRecord } from '../src/analytics/types.ts';
import type { SessionFeedbackRecord } from '../src/feedback/types.ts';
import type { MistakeMemoryItem, VocabularyVaultItem } from '../src/learning/types.ts';
import type { E4PracticeMemoryState } from '../src/practice/types.ts';
import type { E5AdaptiveMemoryState, RoleplaySessionRecord } from '../src/roleplay/types.ts';
import type { RecordedSession } from '../src/storage/learnerMemory.ts';

export type DateRangePresetId = 'today' | 'last7' | 'last30' | 'all' | 'custom';

export interface DateRangeFilter {
  preset: DateRangePresetId;
  customStart?: string;
  customEnd?: string;
}

export interface ResolvedDateBounds {
  preset: DateRangePresetId;
  startMs: number | null;
  endMs: number | null;
  startIso: string | null;
  endIso: string | null;
}

export interface MetricDefinition {
  key: string;
  label: string;
  unit: string;
  formula: string;
  caveat: string;
}

export interface SpeakingSessionPoint {
  sessionId: string;
  dateLabel: string;
  startedAt: string;
  modality: string;
  scenarioLabel: string;
  durationSeconds: number;
  learnerSpeakingSeconds: number | null;
  speakingRateWpm: number | null;
  pauseFrequencyPerMinute: number | null;
  averagePauseDurationSeconds: number | null;
  pitchMeanHz: number | null;
  pitchStdDevHz: number | null;
  learnerTurns: number | null;
  definiteFillerCount: number | null;
  tutorLatencyAvgMs: number | null;
}

export interface UnifiedProgressSummary {
  methodologyVersion: string;
  generatedAt: string;
  dateRange: ResolvedDateBounds;
  overview: {
    totalCompletedConversations: number;
    totalConversationDurationSeconds: number;
    totalLearnerSpeakingSeconds: number | null;
    speakingDurationSessionsCount: number;
    completedPracticeActivitiesCount: number;
    completedPathwayActivitiesCount: number;
    savedVocabularyCount: number;
    addedVocabularyInRangeCount: number;
    dueVocabularyCount: number;
    grammarObservationsCount: number;
    completedGrammarExercisesCount: number;
    completedRoleplaySessionsCount: number;
  };
  speakingAnalytics: {
    contributingSessionCount: number;
    totalLearnerSpeakingSeconds: number | null;
    weightedSpeakingRateWpm: number | null;
    validWpmSessionCount: number;
    weightedAvgPauseDurationSeconds: number | null;
    weightedPauseFrequencyPerMinute: number | null;
    validPauseSessionCount: number;
    weightedPitchMeanHz: number | null;
    weightedPitchStdDevHz: number | null;
    validPitchSessionCount: number;
    weightedTutorLatencyMs: number | null;
    validLatencySessionCount: number;
    totalLearnerTurns: number;
    totalTutorTurns: number;
    totalDefiniteFillers: number | null;
    modalityCounts: Record<'voice' | 'video' | 'text' | 'multimodal', number>;
    comparabilityWarnings: string[];
    speakingSeries: SpeakingSessionPoint[];
  };
  grammarProgress: {
    analyzedSessionCount: number;
    comparableSessionCount: number;
    totalConfirmedErrorsInRange: number;
    totalFeedbackLearnerWords: number;
    normalizedErrorsPer100Words: number | null;
    categories: Array<{ category: string; topicId: string; count: number }>;
    recurringDifficulties: MistakeMemoryItem[];
    improvingOrStabilizedCount: number;
    completedExercisesCount: number;
    correctExercisesCount: number;
    incorrectExercisesCount: number;
    insufficientComparisonData: boolean;
  };
  vocabularyProgress: {
    totalSaved: number;
    newCount: number;
    learningCount: number;
    dueCount: number;
    practicedCount: number;
    completedRevisionsInRange: number;
    successfulRevisionsInRange: number;
    upcomingRevisions: Array<{
      id: string;
      wordOrExpression: string;
      effectiveStatus: string;
      nextReviewAt: string;
    }>;
  };
  practiceHistory: {
    pronunciationAttemptCount: number;
    pronunciationMatchedCount: number;
    pronunciationPartialCount: number;
    pronunciationUncertainCount: number;
    repeatedMismatches: E4PracticeMemoryState['recognitionMismatches'];
    recentPronunciationAttempts: E4PracticeMemoryState['pronunciationHistory'];
    bridgeActivityCount: number;
    bridgeVoiceCount: number;
    bridgeSemanticMatchCount: number;
    recentBridgeRecords: E4PracticeMemoryState['bridgeHistory'];
  };
  roleplayProgress: {
    completedCount: number;
    totalDurationSeconds: number;
    categories: Array<{ category: string; count: number }>;
    sessions: RoleplaySessionRecord[];
  };
  recentActivities: Array<{
    id: string;
    kind: string;
    title: string;
    timestamp: string;
    detail: string;
  }>;
  recommendations: Array<{
    id: string;
    slot: string;
    type: string;
    targetId: string;
    route: string;
    title: string;
    reason: string;
    isPersonalized: boolean;
  }>;
  metricDefinitions: MetricDefinition[];
}

export interface SessionReportBundle {
  methodologyVersion: string;
  generatedAt: string;
  overview: {
    sessionId: string;
    tutorName: string;
    startedAt: string;
    endedAt: string;
    durationSeconds: number;
    interactionMode: string;
    scenarioTitle: string;
    roleplayDifficulty: string | null;
    roleplayObjectives: string[];
    status: string;
  };
  measuredSpeechAnalytics: SessionAnalyticsRecord | null;
  educationalObservations: SessionFeedbackRecord | null;
  transcriptAvailable: boolean;
  recommendedActions: Array<{
    label: string;
    detail: string;
    route: string;
    topicId?: string;
  }>;
  dataQualityNotes: string[];
  privacyNotice: {
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    feedbackConsent: boolean;
    learnerNativeLanguage: string;
  };
}

export const ANALYTICS_REPORT_METHODOLOGY_VERSION: string;
export const DATE_RANGE_PRESETS: Array<{ id: DateRangePresetId; label: string }>;
export const METRIC_DEFINITIONS: MetricDefinition[];

export function resolveDateRangeBounds(dateRange?: DateRangeFilter, nowDate?: Date): ResolvedDateBounds;
export function isTimestampInBounds(timestampVal: unknown, bounds: ResolvedDateBounds): boolean;
export function deduplicateRecordsById<T extends { id?: string }>(records: T[]): T[];
export function aggregateLearnerProgress(params: {
  memory?: unknown;
  learningMemory?: unknown;
  practiceMemory?: unknown;
  adaptiveMemory?: unknown;
  dateRange?: DateRangeFilter;
  nowDate?: Date;
}): UnifiedProgressSummary;
export function buildSessionReport(params: {
  session: RecordedSession;
  profile?: { nativeLanguage?: string };
  customScenarios?: unknown[];
  consent?: { transcriptConsent: boolean; analyticsConsent: boolean; feedbackConsent: boolean };
}): SessionReportBundle | null;
export function exportSummaryCsv(params: {
  memory?: unknown;
  dateRange?: DateRangeFilter;
  nowDate?: Date;
}): string;
export function exportLearningSummaryJson(params: {
  memory?: unknown;
  learningMemory?: unknown;
  practiceMemory?: unknown;
  adaptiveMemory?: unknown;
  dateRange?: DateRangeFilter;
  nowDate?: Date;
}): string;
export function exportPhaseE6ResearchDatasetJson(params: {
  memory?: unknown;
  learningMemory?: unknown;
  practiceMemory?: unknown;
  adaptiveMemory?: unknown;
  dateRange?: DateRangeFilter;
  nowDate?: Date;
}): { allowed: boolean; error: string | null; json: string | null };
