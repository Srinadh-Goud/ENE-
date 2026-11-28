import { pcm16BytesToFloat32, computeRms } from '../audio/pcmCodec.ts';
import { estimatePitchYin } from './pitchEstimator.ts';

export interface WorkerAudioFrameMessage {
  type: 'audio_frame';
  pcmBuffer: ArrayBuffer;
  sampleRate?: number;
  rms?: number;
  timestampMs: number;
  tutorPlaying: boolean;
  micMuted: boolean;
  connected: boolean;
}

export interface WorkerResetMessage {
  type: 'reset';
}

export type WorkerInboundMessage = WorkerAudioFrameMessage | WorkerResetMessage;

export interface WorkerFrameAnalysisResult {
  type: 'frame_result';
  timestampMs: number;
  durationMs: number;
  rms: number;
  noiseFloorRms: number;
  speechThresholdRms: number;
  isSpeechCandidate: boolean;
  echoSuppressed: boolean;
  pitchValid: boolean;
  pitchHz: number | null;
}

const DEFAULT_MIN_SPEECH_RMS = 0.018;
const DEFAULT_NOISE_FLOOR = 0.006;
const NOISE_MULTIPLIER = 2.6;
const ECHO_BARGE_IN_RMS = 0.095;
const PITCH_WINDOW_SAMPLES = 1024;

export class PcmFrameAnalyzer {
  private noiseFloor = DEFAULT_NOISE_FLOOR;
  private prevTail: Float32Array | null = null;

  reset(): void {
    this.noiseFloor = DEFAULT_NOISE_FLOOR;
    this.prevTail = null;
  }

  analyze(msg: Omit<WorkerAudioFrameMessage, 'type'>): WorkerFrameAnalysisResult {
    const sampleRate = msg.sampleRate || 16000;
    const samples = pcm16BytesToFloat32(new Uint8Array(msg.pcmBuffer));
    const durationMs = samples.length > 0 ? (samples.length / sampleRate) * 1000 : 32;
    const rms =
      typeof msg.rms === 'number' && Number.isFinite(msg.rms) ? msg.rms : computeRms(samples);

    if (msg.micMuted || !msg.connected || samples.length === 0) {
      return {
        type: 'frame_result',
        timestampMs: msg.timestampMs,
        durationMs,
        rms: 0,
        noiseFloorRms: this.noiseFloor,
        speechThresholdRms: Math.max(DEFAULT_MIN_SPEECH_RMS, this.noiseFloor * NOISE_MULTIPLIER),
        isSpeechCandidate: false,
        echoSuppressed: false,
        pitchValid: false,
        pitchHz: null,
      };
    }

    // Echo guard while tutor audio is actively playing
    if (msg.tutorPlaying && rms < ECHO_BARGE_IN_RMS) {
      return {
        type: 'frame_result',
        timestampMs: msg.timestampMs,
        durationMs,
        rms,
        noiseFloorRms: this.noiseFloor,
        speechThresholdRms: Math.max(DEFAULT_MIN_SPEECH_RMS, this.noiseFloor * NOISE_MULTIPLIER),
        isSpeechCandidate: false,
        echoSuppressed: true,
        pitchValid: false,
        pitchHz: null,
      };
    }

    const speechThresholdRms = Math.max(DEFAULT_MIN_SPEECH_RMS, this.noiseFloor * NOISE_MULTIPLIER);
    const isSpeechCandidate = rms >= speechThresholdRms;

    // Update adaptive background noise floor only on non-speech frames
    if (!isSpeechCandidate) {
      const alpha = rms < this.noiseFloor ? 0.12 : 0.03;
      this.noiseFloor = Math.max(
        0.003,
        Math.min(0.035, this.noiseFloor * (1 - alpha) + rms * alpha)
      );
    }

    let pitchValid = false;
    let pitchHz: number | null = null;

    if (isSpeechCandidate) {
      let windowSamples: Float32Array;
      if (samples.length >= PITCH_WINDOW_SAMPLES) {
        windowSamples = samples;
      } else if (this.prevTail && this.prevTail.length + samples.length >= PITCH_WINDOW_SAMPLES) {
        windowSamples = new Float32Array(this.prevTail.length + samples.length);
        windowSamples.set(this.prevTail, 0);
        windowSamples.set(samples, this.prevTail.length);
      } else {
        windowSamples = samples;
      }

      if (windowSamples.length >= PITCH_WINDOW_SAMPLES) {
        const res = estimatePitchYin(windowSamples, sampleRate, rms);
        if (res.valid && res.frequencyHz !== null) {
          pitchValid = true;
          pitchHz = res.frequencyHz;
        }
      }
    }

    // Keep last 512 samples as sliding history for 1024-sample YIN windowing
    this.prevTail =
      samples.length >= 512 ? samples.subarray(samples.length - 512).slice() : samples.slice();

    return {
      type: 'frame_result',
      timestampMs: msg.timestampMs,
      durationMs,
      rms,
      noiseFloorRms: Math.round(this.noiseFloor * 10000) / 10000,
      speechThresholdRms: Math.round(speechThresholdRms * 10000) / 10000,
      isSpeechCandidate,
      echoSuppressed: false,
      pitchValid,
      pitchHz,
    };
  }
}

// Run as Web Worker listener only inside a Worker context
const scope = globalThis as unknown as {
  postMessage?: (msg: unknown) => void;
  onmessage?: ((ev: MessageEvent<WorkerInboundMessage>) => void) | null;
  document?: unknown;
};

if (typeof scope.document === 'undefined' && typeof scope.postMessage === 'function') {
  const analyzer = new PcmFrameAnalyzer();
  scope.onmessage = (ev: MessageEvent<WorkerInboundMessage>) => {
    const msg = ev.data;
    if (!msg) return;
    if (msg.type === 'reset') {
      analyzer.reset();
      return;
    }
    if (msg.type === 'audio_frame') {
      const result = analyzer.analyze(msg);
      scope.postMessage?.(result);
    }
  };
}
