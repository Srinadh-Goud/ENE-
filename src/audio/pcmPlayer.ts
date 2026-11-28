import { base64ToBytes, computeRms, pcm16BytesToFloat32 } from './pcmCodec.ts';

export interface AudioPlayerCallbacks {
  onQueueChange?: (status: 'idle' | 'playing', activeNodes: number) => void;
  onLevel?: (rms: number) => void;
  onDrain?: () => void;
}

export interface AudioPlayer {
  enqueue: (base64Pcm: string, sampleRate?: number) => void;
  interrupt: () => void;
  getStatus: () => { status: 'idle' | 'playing'; activeNodes: number; generation: number };
  dispose: () => void;
}

/**
 * Streaming Web Audio PCM16 player with ordered scheduling, generation-based
 * interruption cancellation, and drain detection.
 */
export function createBrowserAudioPlayer(
  audioContext: AudioContext,
  callbacks: AudioPlayerCallbacks = {}
): AudioPlayer {
  let generation = 0;
  let nextStartTime = 0;
  let disposed = false;
  let lastLevelEmitAt = 0;
  let lastQueueStatus: 'idle' | 'playing' = 'idle';
  const activeSources = new Set<AudioBufferSourceNode>();

  const notifyQueue = (force = false) => {
    const active = activeSources.size;
    const status = active > 0 ? 'playing' : 'idle';
    if (force || status !== lastQueueStatus) {
      lastQueueStatus = status;
      callbacks.onQueueChange?.(status, active);
    }
    if (active === 0) {
      lastLevelEmitAt = 0;
      callbacks.onLevel?.(0);
    }
  };

  const enqueue = (base64Pcm: string, sampleRate = 24000) => {
    if (disposed || !base64Pcm) return;
    const chunkGeneration = generation;

    const bytes = base64ToBytes(base64Pcm);
    const samples = pcm16BytesToFloat32(bytes);
    if (samples.length === 0) return;

    // Discard if interrupted or disposed before scheduling.
    if (disposed || chunkGeneration !== generation) return;

    const buffer = audioContext.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(new Float32Array(samples), 0);

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);

    const now = audioContext.currentTime;
    if (nextStartTime < now) {
      nextStartTime = now + 0.015;
    }

    const scheduledAt = nextStartTime;
    nextStartTime = scheduledAt + buffer.duration;

    activeSources.add(source);
    notifyQueue();
    const wallNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (wallNow - lastLevelEmitAt >= 55) {
      lastLevelEmitAt = wallNow;
      callbacks.onLevel?.(computeRms(samples));
    }

    source.onended = () => {
      activeSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      notifyQueue();
      if (!disposed && chunkGeneration === generation && activeSources.size === 0) {
        nextStartTime = 0;
        callbacks.onDrain?.();
      }
    };

    source.start(scheduledAt);
  };

  const interrupt = () => {
    generation += 1;
    nextStartTime = 0;
    const toStop = Array.from(activeSources);
    activeSources.clear();
    for (const source of toStop) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Ignore already-stopped source errors
      }
      try {
        source.disconnect();
      } catch {
        // Ignore
      }
    }
    notifyQueue(true);
  };

  const getStatus = () => ({
    status: activeSources.size > 0 ? ('playing' as const) : ('idle' as const),
    activeNodes: activeSources.size,
    generation,
  });

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    interrupt();
  };

  return { enqueue, interrupt, getStatus, dispose };
}
