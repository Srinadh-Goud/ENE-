import { SpeechAnalyticsSession } from '../analytics/speechAnalyticsEngine.ts';
import { createBrowserMicCapture, type MicCapture } from '../audio/microphoneCapture.ts';
import { bytesToBase64 } from '../audio/pcmCodec.ts';

const TARGET_SAMPLE_RATE = 16000;
const MAX_RECORDING_SECONDS = 25;
const MAX_PCM_BYTES = TARGET_SAMPLE_RATE * 2 * MAX_RECORDING_SECONDS; // 800,000 bytes

export interface ReferenceAudioResult {
  supported: boolean;
  message?: string;
}

export function stopReferenceSpeechPlayback(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel issues on restricted browsers.
    }
  }
}

export function speakReferencePhrase(
  text: string,
  options: {
    slow?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason: string) => void;
  } = {}
): ReferenceAudioResult {
  const clean = text.trim();
  if (!clean) {
    return { supported: false, message: 'Nothing to pronounce.' };
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    const msg = 'Browser speech playback is unavailable in this environment.';
    options.onError?.(msg);
    return { supported: false, message: msg };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices?.() || [];
    const englishVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('en-') && v.localService) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (englishVoice) {
      utterance.voice = englishVoice;
      utterance.lang = englishVoice.lang;
    } else {
      utterance.lang = 'en-US';
    }
    utterance.rate = options.slow ? 0.72 : 0.96;
    utterance.pitch = 1.0;

    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = () => {
      options.onEnd?.();
      options.onError?.('Device voice playback could not play this phrase.');
    };

    window.speechSynthesis.speak(utterance);
    return { supported: true };
  } catch {
    const msg = 'Device speech playback is unavailable right now.';
    options.onError?.(msg);
    return { supported: false, message: msg };
  }
}

export function checkPracticeMicAvailability(isLiveCallActive: boolean): {
  allowed: boolean;
  reason?: string;
} {
  if (isLiveCallActive) {
    return {
      allowed: false,
      reason:
        'A live voice session is currently active and owns the microphone. End the live call first before recording here.',
    };
  }
  return { allowed: true };
}

export interface PracticeRecordingResult {
  audioBase64Pcm16: string;
  sampleRate: number;
  durationSeconds: number;
  peakLevel: number;
  chunkCount: number;
  analyticsSession: SpeechAnalyticsSession;
}

export interface PracticeRecorderHandle {
  start: () => Promise<void>;
  stopAndCollect: () => Promise<PracticeRecordingResult>;
  cancel: () => Promise<void>;
}

/**
 * Isolated microphone recorder for Pronunciation Lab and Native Language Bridge.
 * Reuses the verified /pcm-capture-worklet.js AudioWorklet pipeline while guaranteeing:
 * - Zero overlap with an active Gemini Live voice call
 * - Stops browser speechSynthesis playback before listening
 * - Always releases MediaStream tracks and AudioContext on stop or cancellation
 */
export function createPracticeAudioRecorder(options: {
  isLiveCallActive: boolean;
  onLevel?: (rms: number) => void;
  onAutoStopped?: () => void;
  onError?: (err: Error) => void;
}): PracticeRecorderHandle {
  let audioContext: AudioContext | null = null;
  let micCapture: MicCapture | null = null;
  let analyticsSession: SpeechAnalyticsSession | null = null;
  let chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let peakLevel = 0;
  let startedAtMs = 0;
  let active = false;
  let cleanedUp = false;

  const cleanupHardware = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    active = false;
    try {
      micCapture?.stop();
    } catch {
      // Ignore cleanup error
    }
    micCapture = null;
    if (audioContext && audioContext.state !== 'closed') {
      try {
        await audioContext.close();
      } catch {
        // Ignore close error
      }
    }
    audioContext = null;
  };

  const start = async () => {
    const guard = checkPracticeMicAvailability(options.isLiveCallActive);
    if (!guard.allowed) {
      throw new Error(guard.reason);
    }

    stopReferenceSpeechPlayback();
    cleanedUp = false;
    chunks = [];
    totalBytes = 0;
    peakLevel = 0;
    startedAtMs = Date.now();

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    audioContext = new AudioCtx();
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    analyticsSession = new SpeechAnalyticsSession(startedAtMs, { useWorker: false });
    analyticsSession.setModalityContext({
      mode: 'voice',
      videoActive: false,
      micPermissionGranted: true,
    });
    analyticsSession.recordStateTransition({
      state: 'LISTENING',
      connected: true,
      micMuted: false,
      tutorPlaying: false,
      timestampMs: startedAtMs,
    });

    micCapture = createBrowserMicCapture(audioContext, {
      onChunk: (base64Pcm, rms, pcmBuffer) => {
        if (!active) return;
        let bytes: Uint8Array;
        if (pcmBuffer) {
          bytes = new Uint8Array(pcmBuffer);
        } else {
          const bin = atob(base64Pcm);
          bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        }

        if (totalBytes + bytes.byteLength > MAX_PCM_BYTES) {
          active = false;
          options.onAutoStopped?.();
          return;
        }

        chunks.push(bytes);
        totalBytes += bytes.byteLength;
        if (rms > peakLevel) peakLevel = rms;
        const chunkAb = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(chunkAb).set(bytes);
        analyticsSession?.ingestMicChunk(chunkAb, rms, Date.now());
      },
      onLevel: (rms) => {
        if (active) options.onLevel?.(rms);
      },
      onError: (err) => {
        active = false;
        void cleanupHardware();
        options.onError?.(err);
      },
    });

    active = true;
    try {
      await micCapture.start();
      micCapture.setMuted(false);
      micCapture.setTransmitting(true);
    } catch (err) {
      await cleanupHardware();
      throw err;
    }
  };

  const stopAndCollect = async (): Promise<PracticeRecordingResult> => {
    const endedAtMs = Date.now();
    await cleanupHardware();

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    const audioBase64Pcm16 = merged.byteLength > 0 ? bytesToBase64(merged) : '';
    const session = analyticsSession ?? new SpeechAnalyticsSession(startedAtMs || endedAtMs, { useWorker: false });
    chunks = [];
    totalBytes = 0;

    return {
      audioBase64Pcm16,
      sampleRate: TARGET_SAMPLE_RATE,
      durationSeconds: Math.round(((endedAtMs - startedAtMs) / 1000) * 10) / 10,
      peakLevel,
      chunkCount: merged.byteLength > 0 ? 1 : 0,
      analyticsSession: session,
    };
  };

  const cancel = async () => {
    chunks = [];
    totalBytes = 0;
    await cleanupHardware();
  };

  return {
    start,
    stopAndCollect,
    cancel,
  };
}

export function extractPracticeSpeechMetrics(
  analyticsSession: SpeechAnalyticsSession,
  recognizedTranscript: string,
  durationSeconds: number
) {
  const endedAtMs = Date.now();
  const cleanWords = recognizedTranscript.trim().split(/\s+/).filter(Boolean).length;
  const record = analyticsSession.finalize({
    sessionId: `practice-${endedAtMs}`,
    participantId: 'local-practice',
    learnerIdPresent: false,
    tutorId: 'maya',
    nativeLanguage: 'English',
    endedAtMs,
    transcriptConsent: false,
    analyticsConsent: true,
    studyConsent: false,
    transcripts: recognizedTranscript.trim()
      ? [
          {
            id: `u-${endedAtMs}`,
            turnId: 1,
            role: 'user',
            text: recognizedTranscript.trim(),
            timestamp: endedAtMs,
            finalized: true,
          },
        ]
      : [],
  });

  // Never compute misleading WPM on ultra-short word/phrase attempts (<3s or <4 words)
  const validWpm =
    durationSeconds >= 3 && cleanWords >= 4 ? record.transcriptMeasurements.speakingRateWpm : null;

  return {
    speakingDurationSeconds: record.speechMeasurements.learnerSpeakingSeconds,
    pauseCount: record.speechMeasurements.meaningfulPauseCount ?? 0,
    pitchMeanHz: record.audioMeasurements.pitchMeanHz,
    pitchQuality: record.audioMeasurements.pitchQuality,
    speechRateWpm: validWpm,
    analyticsSnapshot: record,
  };
}
