import type { MicPermissionState } from '../types/voice.ts';
import { bytesToBase64 } from './pcmCodec.ts';

export interface MicCaptureCallbacks {
  onChunk: (base64Pcm: string, rms: number, pcmBuffer?: ArrayBuffer) => void;
  onLevel?: (rms: number) => void;
  onError?: (err: Error) => void;
}

export interface MicCapture {
  start: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  setTransmitting: (enabled: boolean) => void;
  isMuted: () => boolean;
  stop: () => void;
}

export async function queryMicPermission(): Promise<MicPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function classifyMicrophoneError(err: unknown): Error {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? 'Microphone initialization failed');
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return new Error('Microphone permission was denied. Allow microphone access in your browser and try again.');
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return new Error('No microphone input device was found on this computer.');
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return new Error('Microphone is currently busy or unavailable in another application.');
  }
  if (name === 'OverconstrainedError') {
    return new Error(`Unsupported audio constraint: ${msg}`);
  }
  return new Error(msg);
}

/**
 * Browser microphone capture using getUserMedia + AudioWorklet with continuous
 * resampling to 16kHz mono little-endian PCM and silent graph termination.
 */
export function createBrowserMicCapture(
  audioContext: AudioContext,
  callbacks: MicCaptureCallbacks
): MicCapture {
  let stream: MediaStream | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let silentGain: GainNode | null = null;
  let muted = false;
  let transmitting = false;
  let stopped = false;

  const start = async () => {
    if (stopped) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Browser microphone capture (getUserMedia) is not supported in this context.');
    }
    if (!audioContext.audioWorklet) {
      throw new Error('AudioWorklet is unavailable. Open ENE 2.0 on localhost or HTTPS.');
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      throw classifyMicrophoneError(err);
    }

    if (stopped) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
      return;
    }

    await audioContext.audioWorklet.addModule('/pcm-capture-worklet.js');

    if (stopped) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
      return;
    }

    sourceNode = audioContext.createMediaStreamSource(stream);
    workletNode = new AudioWorkletNode(audioContext, 'pcm-capture-worklet', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
    });

    // Route through zero-gain sink so the AudioWorklet pulls frames without speaker feedback.
    silentGain = audioContext.createGain();
    silentGain.gain.value = 0;

    workletNode.port.onmessage = (event: MessageEvent<{ pcmBuffer: ArrayBuffer; rms: number }>) => {
      if (stopped) return;
      const { pcmBuffer, rms } = event.data;
      if (muted) {
        callbacks.onLevel?.(0);
        return;
      }
      callbacks.onLevel?.(rms);
      if (!transmitting) return;
      const base64 = bytesToBase64(new Uint8Array(pcmBuffer));
      callbacks.onChunk(base64, rms, pcmBuffer);
    };

    sourceNode.connect(workletNode);
    workletNode.connect(silentGain);
    silentGain.connect(audioContext.destination);
  };

  const setMuted = (nextMuted: boolean) => {
    muted = nextMuted;
    if (muted) {
      callbacks.onLevel?.(0);
    }
  };

  const setTransmitting = (enabled: boolean) => {
    transmitting = enabled;
  };

  const isMuted = () => muted;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    transmitting = false;

    if (workletNode) {
      workletNode.port.onmessage = null;
      try {
        workletNode.disconnect();
      } catch {
        // Ignore
      }
      workletNode = null;
    }
    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // Ignore
      }
      sourceNode = null;
    }
    if (silentGain) {
      try {
        silentGain.disconnect();
      } catch {
        // Ignore
      }
      silentGain = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      stream = null;
    }
  };

  return { start, setMuted, setTransmitting, isMuted, stop };
}
