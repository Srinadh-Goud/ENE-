export const ANALYTICS_SCHEMA_VERSION = 1;

export type InteractionModality = 'voice' | 'video' | 'text' | 'multimodal';

export type MetricAvailability =
  | 'available'
  | 'unavailable'
  | 'not_applicable'
  | 'insufficient_data';

export type TimelineRole = 'learner' | 'tutor' | 'pause' | 'muted' | 'disconnected';

export interface SpeechTimelineSegment {
  role: TimelineRole;
  startMs: number;
  endMs: number;
  label: string;
}

export interface FillerCandidateDetail {
  token: string;
  category: 'definite' | 'context_dependent';
  count: number;
}

export interface SessionAnalyticsRecord {
  analyticsSchemaVersion: number;
  sessionId: string;
  participantId: string | null;
  learnerIdPresent: boolean;
  interactionMode: InteractionModality;
  tutorId: string;
  nativeLanguage: string;
  timestamps: {
    startedAt: string;
    endedAt: string;
    totalDurationSeconds: number;
  };
  speechMeasurements: {
    learnerSpeakingSeconds: number | null;
    tutorSpeakingSeconds: number | null;
    learnerTurns: number;
    tutorTurns: number;
    meaningfulPauseCount: number | null;
    totalPauseDurationSeconds: number | null;
    averagePauseDurationSeconds: number | null;
    pauseFrequencyPerSpeakingMinute: number | null;
    tutorResponseLatencyAvgMs: number | null;
    tutorResponseLatencySamplesMs: number[];
    mutedDurationSeconds: number;
    disconnectedDurationSeconds: number;
  };
  transcriptMeasurements: {
    learnerWordCount: number | null;
    tutorWordCount: number | null;
    speakingRateWpm: number | null;
    speakingRateReliable: boolean;
    speakingRateNote: string | null;
    multilingualOrNonLatinDetected: boolean;
    definiteFillerCount: number | null;
    uncertainFillerCount: number | null;
    fillerCandidates: FillerCandidateDetail[];
  };
  audioMeasurements: {
    pitchMeanHz: number | null;
    pitchMedianHz: number | null;
    pitchStdDevHz: number | null;
    pitchRangeHz: number | null;
    validVoicedFrameCount: number;
    analyzedFrameCount: number;
    rejectedFrameCount: number;
    pitchQuality: 'good' | 'limited' | 'insufficient' | 'not_applicable';
    noiseFloorRms: number | null;
    echoSuppressedFrames: number;
  };
  timelineSegments: SpeechTimelineSegment[];
  dataQuality: {
    micPermissionGranted: boolean;
    audioChunksAnalyzed: number;
    transcriptFinalizedTurns: number;
    notes: string[];
  };
  availability: {
    learnerSpeakingDuration: MetricAvailability;
    pauses: MetricAvailability;
    speakingRateWpm: MetricAvailability;
    fillerAnalysis: MetricAvailability;
    pitch: MetricAvailability;
    tutorResponseLatency: MetricAvailability;
    timeline: MetricAvailability;
  };
  consent: {
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    studyConsent: boolean;
  };
}
