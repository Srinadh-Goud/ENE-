import type { ConversationState, TranscriptEntry } from '../types/voice.ts';
import { summarizePitchSamples } from './pitchEstimator.ts';
import { PcmFrameAnalyzer, type WorkerFrameAnalysisResult } from './speechAnalyticsWorker.ts';
import { computeTranscriptMetrics } from './transcriptMetrics.ts';
import {
  ANALYTICS_SCHEMA_VERSION,
  type InteractionModality,
  type MetricAvailability,
  type SessionAnalyticsRecord,
  type SpeechTimelineSegment,
  type TimelineRole,
} from './types.ts';

export interface SpeechAnalyticsConfig {
  hangoverMs?: number;
  minSpeechBurstMs?: number;
  meaningfulPauseMinMs?: number;
  meaningfulPauseMaxMs?: number;
  useWorker?: boolean;
}

const DEFAULT_HANGOVER_MS = 240;
const DEFAULT_MIN_SPEECH_BURST_MS = 120;
const DEFAULT_MEANINGFUL_PAUSE_MIN_MS = 400;
const DEFAULT_MEANINGFUL_PAUSE_MAX_MS = 12000;
const MAX_TIMELINE_SEGMENTS = 160;

interface SpanWindow {
  role: TimelineRole;
  startMs: number;
  endMs: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Independent, non-blocking speech analytics session accumulator.
 * Processes microphone chunks asynchronously (via Web Worker when available, or
 * shared analyzer fallback in Node tests) alongside provider turn & latency events.
 */
export class SpeechAnalyticsSession {
  private readonly sessionStartMs: number;
  private readonly cfg: Required<Omit<SpeechAnalyticsConfig, 'useWorker'>>;
  private readonly localAnalyzer = new PcmFrameAnalyzer();
  private worker: Worker | null = null;

  private audioChunksAnalyzed = 0;
  private analyzedPitchFrames = 0;
  private rejectedPitchFrames = 0;
  private echoSuppressedFrames = 0;
  private lastNoiseFloorRms: number | null = null;
  private validPitchHz: number[] = [];

  private currentState: ConversationState = 'IDLE';
  private micMuted = false;
  private connected = false;
  private tutorPlaying = false;
  private micPermissionGranted = false;
  private interactionMode: InteractionModality = 'voice';
  private videoUsed = false;

  // Timing & state spans (ms relative to wall clock, normalized at finalize)
  private lastAccountedMs: number;
  private currentBackgroundRole: 'tutor' | 'muted' | 'disconnected' | null = null;
  private backgroundStartMs: number | null = null;
  private tutorSpeakingMs = 0;
  private mutedDurationMs = 0;
  private disconnectedDurationMs = 0;

  // Learner VAD burst & pause state within current listening turn
  private learnerTurnBurstActive = false;
  private learnerTurnHasConfirmedSpeech = false;
  private activeBurstStartMs: number | null = null;
  private lastSpeechCandidateMs: number | null = null;
  private lastConfirmedSpeechEndMs: number | null = null;
  private learnerSpeakingMs = 0;
  private meaningfulPauseCount = 0;
  private totalPauseMs = 0;

  private latencySamplesMs: number[] = [];
  private timelineSpans: SpanWindow[] = [];

  constructor(startedAtMs: number = Date.now(), config: SpeechAnalyticsConfig = {}) {
    this.sessionStartMs = startedAtMs;
    this.lastAccountedMs = startedAtMs;
    this.cfg = {
      hangoverMs: config.hangoverMs ?? DEFAULT_HANGOVER_MS,
      minSpeechBurstMs: config.minSpeechBurstMs ?? DEFAULT_MIN_SPEECH_BURST_MS,
      meaningfulPauseMinMs: config.meaningfulPauseMinMs ?? DEFAULT_MEANINGFUL_PAUSE_MIN_MS,
      meaningfulPauseMaxMs: config.meaningfulPauseMaxMs ?? DEFAULT_MEANINGFUL_PAUSE_MAX_MS,
    };

    const allowWorker = config.useWorker !== false && typeof Worker !== 'undefined';
    if (allowWorker) {
      try {
        this.worker = new Worker(new URL('./speechAnalyticsWorker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (ev: MessageEvent<WorkerFrameAnalysisResult>) => {
          if (ev.data?.type === 'frame_result') {
            this.applyFrameResult(ev.data);
          }
        };
        this.worker.onerror = () => {
          // Non-fatal: analytics silently degrades cleanly if Worker cannot initialize
          this.disposeWorker();
        };
      } catch {
        this.worker = null;
      }
    }
  }

  private disposeWorker(): void {
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      try {
        this.worker.terminate();
      } catch {
        // Ignore
      }
      this.worker = null;
    }
  }

  dispose(): void {
    this.disposeWorker();
  }

  private pushSpan(role: TimelineRole, startMs: number, endMs: number): void {
    if (endMs <= startMs) return;
    const relStart = Math.max(0, startMs - this.sessionStartMs);
    const relEnd = Math.max(relStart, endMs - this.sessionStartMs);
    if (relEnd <= relStart) return;

    const prev = this.timelineSpans[this.timelineSpans.length - 1];
    if (prev && prev.role === role && relStart - prev.endMs <= 160) {
      prev.endMs = Math.max(prev.endMs, relEnd);
      return;
    }
    if (this.timelineSpans.length < MAX_TIMELINE_SEGMENTS) {
      this.timelineSpans.push({ role, startMs: relStart, endMs: relEnd });
    }
  }

  private closeActiveLearnerBurst(atMs: number, resetTurnHistory: boolean): void {
    if (this.learnerTurnBurstActive && this.activeBurstStartMs !== null) {
      const burstEnd = Math.min(
        atMs,
        (this.lastSpeechCandidateMs ?? atMs) + this.cfg.hangoverMs
      );
      const burstDuration = Math.max(0, burstEnd - this.activeBurstStartMs);
      if (burstDuration >= this.cfg.minSpeechBurstMs) {
        this.learnerSpeakingMs += burstDuration;
        this.learnerTurnHasConfirmedSpeech = true;
        this.lastConfirmedSpeechEndMs = burstEnd;
        this.pushSpan('learner', this.activeBurstStartMs, burstEnd);
      }
    }
    this.learnerTurnBurstActive = false;
    this.activeBurstStartMs = null;
    this.lastSpeechCandidateMs = null;

    if (resetTurnHistory) {
      this.learnerTurnHasConfirmedSpeech = false;
      this.lastConfirmedSpeechEndMs = null;
    }
  }

  private updateBackgroundState(atMs: number): void {
    const targetRole: 'tutor' | 'muted' | 'disconnected' | null =
      !this.connected || this.currentState === 'CONNECTING'
        ? 'disconnected'
        : this.micMuted
          ? 'muted'
          : this.tutorPlaying || this.currentState === 'SPEAKING' || this.currentState === 'GREETING'
            ? 'tutor'
            : null;

    const boundedAt = Math.max(this.lastAccountedMs, atMs);

    if (this.currentBackgroundRole !== null && this.backgroundStartMs !== null) {
      const delta = Math.max(0, boundedAt - this.backgroundStartMs);
      if (this.currentBackgroundRole === 'disconnected') {
        this.disconnectedDurationMs += delta;
        this.pushSpan('disconnected', this.backgroundStartMs, boundedAt);
      } else if (this.currentBackgroundRole === 'muted') {
        this.mutedDurationMs += delta;
        this.pushSpan('muted', this.backgroundStartMs, boundedAt);
      } else if (this.currentBackgroundRole === 'tutor') {
        this.tutorSpeakingMs += delta;
        this.pushSpan('tutor', this.backgroundStartMs, boundedAt);
      }
    }

    if (targetRole !== null) {
      // Listening to tutor, muted, or disconnected periods must never count as learner hesitation
      const resetTurn = targetRole !== null;
      this.closeActiveLearnerBurst(boundedAt, resetTurn);
      this.currentBackgroundRole = targetRole;
      this.backgroundStartMs = boundedAt;
    } else {
      this.currentBackgroundRole = null;
      this.backgroundStartMs = null;
      if (this.currentState === 'THINKING') {
        // Learner finished speaking and provider is preparing response
        this.closeActiveLearnerBurst(boundedAt, true);
      }
    }

    this.lastAccountedMs = boundedAt;
  }

  setModalityContext(opts: {
    mode?: InteractionModality;
    micPermissionGranted?: boolean;
    videoActive?: boolean;
  }): void {
    if (opts.mode) this.interactionMode = opts.mode;
    if (typeof opts.micPermissionGranted === 'boolean') {
      this.micPermissionGranted = opts.micPermissionGranted;
    }
    if (opts.videoActive) {
      this.videoUsed = true;
    }
  }

  recordStateTransition(params: {
    state: ConversationState;
    connected: boolean;
    micMuted: boolean;
    tutorPlaying: boolean;
    timestampMs?: number;
  }): void {
    const atMs = params.timestampMs ?? Date.now();
    this.currentState = params.state;
    this.connected = params.connected;
    this.micMuted = params.micMuted;
    this.tutorPlaying = params.tutorPlaying;
    this.updateBackgroundState(atMs);
  }

  recordResponseLatency(latencyMs: number): void {
    if (Number.isFinite(latencyMs) && latencyMs >= 0 && latencyMs < 60_000) {
      this.latencySamplesMs.push(Math.round(latencyMs));
    }
  }

  /**
   * Non-blocking microphone chunk ingestion. Does not block caller audio sending.
   */
  ingestMicChunk(pcmBuffer: ArrayBuffer, rms: number, timestampMs: number = Date.now()): void {
    if (!pcmBuffer || pcmBuffer.byteLength === 0) return;

    const msg = {
      type: 'audio_frame' as const,
      pcmBuffer,
      sampleRate: 16000,
      rms,
      timestampMs,
      tutorPlaying:
        this.tutorPlaying || this.currentState === 'SPEAKING' || this.currentState === 'GREETING',
      micMuted: this.micMuted,
      connected: this.connected,
    };

    if (this.worker) {
      // Transfer a clean copy/buffer to the worker off-thread
      const copy = pcmBuffer.slice(0);
      this.worker.postMessage({ ...msg, pcmBuffer: copy }, [copy]);
      return;
    }

    const result = this.localAnalyzer.analyze(msg);
    this.applyFrameResult(result);
  }

  /**
   * Direct frame processing helper useful in synchronous tests.
   */
  applyFrameResult(res: WorkerFrameAnalysisResult): void {
    this.audioChunksAnalyzed += 1;
    this.lastNoiseFloorRms = res.noiseFloorRms;

    if (res.echoSuppressed) {
      this.echoSuppressedFrames += 1;
      return;
    }

    // Ignore VAD decisions while background state (muted, disconnected, tutor playback) is active
    if (
      !this.connected ||
      this.micMuted ||
      this.tutorPlaying ||
      this.currentState === 'SPEAKING' ||
      this.currentState === 'GREETING' ||
      this.currentState === 'THINKING'
    ) {
      return;
    }

    if (res.isSpeechCandidate) {
      this.analyzedPitchFrames += 1;
      if (res.pitchValid && res.pitchHz !== null) {
        this.validPitchHz.push(res.pitchHz);
      } else {
        this.rejectedPitchFrames += 1;
      }

      if (!this.learnerTurnBurstActive) {
        // Check if a meaningful hesitation pause occurred since the previous burst in this turn
        if (this.learnerTurnHasConfirmedSpeech && this.lastConfirmedSpeechEndMs !== null) {
          const gapMs = res.timestampMs - this.lastConfirmedSpeechEndMs;
          if (
            gapMs >= this.cfg.meaningfulPauseMinMs &&
            gapMs <= this.cfg.meaningfulPauseMaxMs
          ) {
            this.meaningfulPauseCount += 1;
            this.totalPauseMs += gapMs;
            this.pushSpan('pause', this.lastConfirmedSpeechEndMs, res.timestampMs);
          }
        }
        this.learnerTurnBurstActive = true;
        this.activeBurstStartMs = res.timestampMs;
      }
      this.lastSpeechCandidateMs = res.timestampMs + res.durationMs;
      return;
    }

    // Silence frame while learner burst was active: wait for hangover before closing
    if (
      this.learnerTurnBurstActive &&
      this.lastSpeechCandidateMs !== null &&
      res.timestampMs - this.lastSpeechCandidateMs > this.cfg.hangoverMs
    ) {
      this.closeActiveLearnerBurst(res.timestampMs, false);
    }
  }

  /**
   * Build the complete structured analytics summary when a call finishes.
   * Substitutes null (never fake numbers) when measurements are unavailable.
   */
  finalize(params: {
    sessionId: string;
    endedAtMs?: number;
    tutorId: string;
    nativeLanguage: string;
    participantId: string | null;
    learnerIdPresent: boolean;
    transcripts: TranscriptEntry[];
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    studyConsent: boolean;
    initialLatencySamplesMs?: number[];
  }): SessionAnalyticsRecord {
    const endedAtMs = Math.max(this.sessionStartMs, params.endedAtMs ?? Date.now());
    this.updateBackgroundState(endedAtMs);
    this.closeActiveLearnerBurst(endedAtMs, true);
    this.disposeWorker();

    const totalDurationSeconds = round2((endedAtMs - this.sessionStartMs) / 1000);
    const hasAudioCapture = this.audioChunksAnalyzed > 0 || this.micPermissionGranted;
    const effectiveModality: InteractionModality =
      !hasAudioCapture && params.transcripts.some((t) => t.role === 'user')
        ? 'text'
        : this.videoUsed && hasAudioCapture
          ? this.interactionMode === 'multimodal'
            ? 'multimodal'
            : 'video'
          : this.interactionMode;

    const isTextOnly = effectiveModality === 'text' && !hasAudioCapture;

    const learnerSpeakingSeconds = isTextOnly ? null : round2(this.learnerSpeakingMs / 1000);
    const tutorSpeakingSeconds = round2(this.tutorSpeakingMs / 1000);
    const mutedDurationSeconds = round2(this.mutedDurationMs / 1000);
    const disconnectedDurationSeconds = round2(this.disconnectedDurationMs / 1000);

    const totalPauseDurationSeconds = isTextOnly ? null : round2(this.totalPauseMs / 1000);
    const meaningfulPauseCount = isTextOnly ? null : this.meaningfulPauseCount;
    const averagePauseDurationSeconds =
      isTextOnly || meaningfulPauseCount === null || meaningfulPauseCount === 0 || totalPauseDurationSeconds === null
        ? null
        : round2(totalPauseDurationSeconds / meaningfulPauseCount);

    const pauseFrequencyPerSpeakingMinute =
      isTextOnly ||
      meaningfulPauseCount === null ||
      learnerSpeakingSeconds === null ||
      learnerSpeakingSeconds < 3
        ? null
        : round2(meaningfulPauseCount / (learnerSpeakingSeconds / 60));

    const transcriptMetrics = computeTranscriptMetrics(params.transcripts, learnerSpeakingSeconds, {
      requireFinalized: false,
    });

    const pitchSummary = summarizePitchSamples(
      this.validPitchHz,
      this.analyzedPitchFrames,
      this.rejectedPitchFrames,
      !isTextOnly
    );

    const combinedLatencies =
      params.initialLatencySamplesMs && params.initialLatencySamplesMs.length > 0
        ? params.initialLatencySamplesMs
        : this.latencySamplesMs;
    const tutorResponseLatencyAvgMs =
      combinedLatencies.length > 0
        ? Math.round(combinedLatencies.reduce((a, b) => a + b, 0) / combinedLatencies.length)
        : null;

    const timelineSegments: SpeechTimelineSegment[] = this.timelineSpans.map((span) => ({
      role: span.role,
      startMs: Math.round(span.startMs),
      endMs: Math.round(span.endMs),
      label:
        span.role === 'learner'
          ? 'Learner speaking'
          : span.role === 'tutor'
            ? 'Tutor speaking'
            : span.role === 'pause'
              ? 'Learner pause'
              : span.role === 'muted'
                ? 'Microphone muted'
                : 'Disconnected / reconnecting',
    }));

    const qualityNotes: string[] = [];
    if (isTextOnly) {
      qualityNotes.push('Text-only interaction: acoustic duration, pause, and pitch metrics are not applicable.');
    }
    if (!isTextOnly && !hasAudioCapture) {
      qualityNotes.push('No microphone audio chunks were captured; acoustic metrics unavailable.');
    }
    if (this.echoSuppressedFrames > 0) {
      qualityNotes.push(
        `Echo guard filtered ${this.echoSuppressedFrames} microphone frames captured during tutor playback.`
      );
    }
    if (transcriptMetrics.speakingRateNote) {
      qualityNotes.push(transcriptMetrics.speakingRateNote);
    }
    if (!isTextOnly && pitchSummary.pitchQuality === 'insufficient') {
      qualityNotes.push(
        `Insufficient voiced frames (${pitchSummary.validVoicedFrameCount}) for reliable pitch estimation.`
      );
    }

    const availability = {
      learnerSpeakingDuration: isTextOnly
        ? ('not_applicable' as MetricAvailability)
        : hasAudioCapture
          ? ('available' as MetricAvailability)
          : ('unavailable' as MetricAvailability),
      pauses: isTextOnly
        ? ('not_applicable' as MetricAvailability)
        : learnerSpeakingSeconds !== null && learnerSpeakingSeconds > 0
          ? ('available' as MetricAvailability)
          : ('insufficient_data' as MetricAvailability),
      speakingRateWpm: isTextOnly
        ? ('not_applicable' as MetricAvailability)
        : transcriptMetrics.speakingRateWpm !== null
          ? ('available' as MetricAvailability)
          : ('insufficient_data' as MetricAvailability),
      fillerAnalysis:
        transcriptMetrics.learnerWordCount > 0
          ? ('available' as MetricAvailability)
          : ('insufficient_data' as MetricAvailability),
      pitch: isTextOnly
        ? ('not_applicable' as MetricAvailability)
        : pitchSummary.pitchMeanHz !== null
          ? ('available' as MetricAvailability)
          : ('insufficient_data' as MetricAvailability),
      tutorResponseLatency:
        tutorResponseLatencyAvgMs !== null
          ? ('available' as MetricAvailability)
          : ('unavailable' as MetricAvailability),
      timeline:
        timelineSegments.length > 0
          ? ('available' as MetricAvailability)
          : ('unavailable' as MetricAvailability),
    };

    return {
      analyticsSchemaVersion: ANALYTICS_SCHEMA_VERSION,
      sessionId: params.sessionId,
      participantId: params.participantId,
      learnerIdPresent: params.learnerIdPresent,
      interactionMode: effectiveModality,
      tutorId: params.tutorId,
      nativeLanguage: params.nativeLanguage,
      timestamps: {
        startedAt: new Date(this.sessionStartMs).toISOString(),
        endedAt: new Date(endedAtMs).toISOString(),
        totalDurationSeconds,
      },
      speechMeasurements: {
        learnerSpeakingSeconds,
        tutorSpeakingSeconds,
        learnerTurns: transcriptMetrics.learnerTurns,
        tutorTurns: transcriptMetrics.tutorTurns,
        meaningfulPauseCount,
        totalPauseDurationSeconds,
        averagePauseDurationSeconds,
        pauseFrequencyPerSpeakingMinute,
        tutorResponseLatencyAvgMs,
        tutorResponseLatencySamplesMs: combinedLatencies.slice(-30),
        mutedDurationSeconds,
        disconnectedDurationSeconds,
      },
      transcriptMeasurements: {
        learnerWordCount: transcriptMetrics.learnerWordCount,
        tutorWordCount: transcriptMetrics.tutorWordCount,
        speakingRateWpm: isTextOnly ? null : transcriptMetrics.speakingRateWpm,
        speakingRateReliable: isTextOnly ? false : transcriptMetrics.speakingRateReliable,
        speakingRateNote: isTextOnly ? 'Not applicable in text-only mode.' : transcriptMetrics.speakingRateNote,
        multilingualOrNonLatinDetected: transcriptMetrics.multilingualOrNonLatinDetected,
        definiteFillerCount: transcriptMetrics.definiteFillerCount,
        uncertainFillerCount: transcriptMetrics.uncertainFillerCount,
        fillerCandidates: transcriptMetrics.fillerCandidates,
      },
      audioMeasurements: {
        pitchMeanHz: pitchSummary.pitchMeanHz,
        pitchMedianHz: pitchSummary.pitchMedianHz,
        pitchStdDevHz: pitchSummary.pitchStdDevHz,
        pitchRangeHz: pitchSummary.pitchRangeHz,
        validVoicedFrameCount: pitchSummary.validVoicedFrameCount,
        analyzedFrameCount: pitchSummary.analyzedFrameCount,
        rejectedFrameCount: pitchSummary.rejectedFrameCount,
        pitchQuality: pitchSummary.pitchQuality,
        noiseFloorRms: this.lastNoiseFloorRms,
        echoSuppressedFrames: this.echoSuppressedFrames,
      },
      timelineSegments,
      dataQuality: {
        micPermissionGranted: this.micPermissionGranted,
        audioChunksAnalyzed: this.audioChunksAnalyzed,
        transcriptFinalizedTurns: transcriptMetrics.finalizedTurnCount,
        notes: qualityNotes,
      },
      availability,
      consent: {
        transcriptConsent: params.transcriptConsent,
        analyticsConsent: params.analyticsConsent,
        studyConsent: params.studyConsent,
      },
    };
  }
}
