import { createBrowserMicCapture, queryMicPermission, type MicCapture } from '../audio/microphoneCapture.ts';
import { createBrowserAudioPlayer, type AudioPlayer } from '../audio/pcmPlayer.ts';
import { SpeechAnalyticsSession } from '../analytics/speechAnalyticsEngine.ts';
import type { InteractionModality, SessionAnalyticsRecord } from '../analytics/types.ts';
import type { PersonalizationPayload } from '../../shared/personalization.mjs';
import { apiUrl, wsUrl as resolveWsUrl } from '../lib/runtimeConfig.ts';
import type {
  ConnectionStatus,
  ControllerSnapshot,
  ConversationState,
  MicPermissionState,
  RuntimeDiagnostics,
  ServerMessage,
  TranscriptEntry,
} from '../types/voice.ts';
import { appendTranscriptDelta, finalizeTurnTranscripts } from './transcriptReducer.ts';

export interface WebSocketLike {
  readyState: number;
  bufferedAmount?: number;
  onopen: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
  onclose: ((ev?: { code?: number; reason?: string }) => void) | null;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
}

export interface AudioContextLike {
  state: AudioContextState;
  resume: () => Promise<void>;
  close: () => Promise<void>;
}

export interface ControllerDeps {
  createWebSocket?: (url: string) => WebSocketLike;
  createAudioContext?: () => AudioContextLike;
  createMicCapture?: (ctx: AudioContextLike, callbacks: {
    onChunk: (base64Pcm: string, rms: number, pcmBuffer?: ArrayBuffer) => void;
    onLevel?: (rms: number) => void;
    onError?: (err: Error) => void;
  }) => MicCapture;
  createAudioPlayer?: (ctx: AudioContextLike, callbacks: {
    onQueueChange?: (status: 'idle' | 'playing', activeNodes: number) => void;
    onLevel?: (rms: number) => void;
    onDrain?: () => void;
  }) => AudioPlayer;
  checkMicPermission?: () => Promise<MicPermissionState>;
  fetchHealth?: () => Promise<{
    ok: boolean;
    sdkVersion?: string;
    hasApiKey?: boolean;
    configuredModel?: string | null;
  }>;
  getWsUrl?: () => string;
  connectTimeoutMs?: number;
  greetingTimeoutMs?: number;
  responseTimeoutMs?: number;
  interruptedPulseMs?: number;
  analyticsUseWorker?: boolean;
}

const DEFAULT_CONNECT_TIMEOUT_MS = 15000;
const DEFAULT_GREETING_TIMEOUT_MS = 15000;
const DEFAULT_RESPONSE_TIMEOUT_MS = 15000;
const DEFAULT_INTERRUPTED_PULSE_MS = 400;
const LEVEL_EMIT_INTERVAL_MS = 60;
const MAX_WS_BUFFERED_BYTES = 64 * 1024;
const AUDIO_CHUNK_CADENCE_MS = 40;

function createInitialDiagnostics(): RuntimeDiagnostics {
  return {
    backendAvailable: 'unknown',
    providerReady: false,
    selectedModel: null,
    sdkVersion: null,
    sessionConnectionStatus: 'disconnected',
    greetingRequested: false,
    firstGreetingAudioReceived: false,
    greetingLatencyMs: null,
    micPermission: 'unknown',
    audioContextState: 'uninitialized',
    inputChunksSent: 0,
    outputChunksReceived: 0,
    playbackQueueStatus: 'idle',
    playbackActiveNodes: 0,
    conversationState: 'IDLE',
    lastProviderEvent: null,
    lastSanitizedError: null,
    lastResponseLatencyMs: null,
    micMuted: false,
    sessionId: null,
    tutorId: null,
    tutorName: null,
    voiceName: null,
    videoFramesSent: 0,
    wsConnectMs: null,
    modelResolutionMs: null,
    firstPartialTranscriptMs: null,
    avgResponseLatencyMs: null,
    droppedInputChunks: 0,
    wsBufferedBytes: 0,
    chunkCadenceMs: AUDIO_CHUNK_CADENCE_MS,
  };
}

function defaultWsUrl(): string {
  return resolveWsUrl('/ws/live');
}

async function defaultFetchHealth() {
  const res = await fetch(apiUrl('/api/health'));
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return (await res.json()) as {
    ok: boolean;
    sdkVersion?: string;
    hasApiKey?: boolean;
    configuredModel?: string | null;
  };
}

/**
 * Single authoritative lifecycle controller for ENE 2.0 Phase B voice calls.
 * Uses epoch guards to prevent stale async callbacks or StrictMode double calls
 * from mutating an ended or newer session.
 */
export class ConversationController {
  private deps: ControllerDeps;
  private listeners = new Set<(snapshot: ControllerSnapshot) => void>();

  private epoch = 0;
  private state: ConversationState = 'IDLE';
  private connectionStatus: ConnectionStatus = 'disconnected';
  private transcripts: TranscriptEntry[] = [];
  private diagnostics: RuntimeDiagnostics = createInitialDiagnostics();
  private micLevel = 0;
  private tutorLevel = 0;
  private callStartedAt: number | null = null;

  private ws: WebSocketLike | null = null;
  private audioContext: AudioContextLike | null = null;
  private mic: MicCapture | null = null;
  private player: AudioPlayer | null = null;

  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private greetingTimer: ReturnType<typeof setTimeout> | null = null;
  private responseTimer: ReturnType<typeof setTimeout> | null = null;
  private interruptedTimer: ReturnType<typeof setTimeout> | null = null;

  private greetingRequestedAt: number | null = null;
  private wsConnectStartedAt: number | null = null;
  private turnSpeechFirstChunkAt: number | null = null;
  private userSpeechAt: number | null = null;
  private responseLatencySamples: number[] = [];
  private lastLevelEmitAt = 0;
  private pendingTurnComplete = false;
  private activeTurnId = 1;
  private micMuted = false;
  private micInitialized = false;
  private analyticsSession: SpeechAnalyticsSession | null = null;
  private analyticsModality: InteractionModality = 'voice';
  private analyticsVideoUsed = false;

  constructor(deps: ControllerDeps = {}) {
    this.deps = deps;
  }

  private emitLevelThrottled(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastLevelEmitAt >= LEVEL_EMIT_INTERVAL_MS) {
      this.lastLevelEmitAt = now;
      this.emit();
    }
  }

  subscribe(listener: (snapshot: ControllerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): ControllerSnapshot {
    return {
      state: this.state,
      connectionStatus: this.connectionStatus,
      transcripts: this.transcripts,
      diagnostics: { ...this.diagnostics },
      micLevel: this.micLevel,
      tutorLevel: this.tutorLevel,
      callStartedAt: this.callStartedAt,
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private syncAnalyticsState() {
    this.analyticsSession?.recordStateTransition({
      state: this.state,
      connected: this.connectionStatus === 'connected',
      micMuted: this.micMuted,
      tutorPlaying: this.diagnostics.playbackQueueStatus === 'playing',
    });
  }

  private setState(nextState: ConversationState) {
    this.state = nextState;
    this.diagnostics.conversationState = nextState;
    this.syncAnalyticsState();
    this.emit();
  }

  private clearTimers() {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.greetingTimer) {
      clearTimeout(this.greetingTimer);
      this.greetingTimer = null;
    }
    if (this.responseTimer) {
      clearTimeout(this.responseTimer);
      this.responseTimer = null;
    }
    if (this.interruptedTimer) {
      clearTimeout(this.interruptedTimer);
      this.interruptedTimer = null;
    }
  }

  private cleanupResources() {
    this.clearTimers();

    if (this.mic) {
      this.mic.stop();
      this.mic = null;
    }
    if (this.player) {
      this.player.dispose();
      this.player = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        if (this.ws.readyState === 0 || this.ws.readyState === 1) {
          this.ws.send(JSON.stringify({ type: 'stop' }));
          this.ws.close(1000, 'call_ended');
        }
      } catch {
        // Ignore WS close errors during teardown
      }
      this.ws = null;
    }
    if (this.audioContext) {
      const ctx = this.audioContext;
      this.audioContext = null;
      void ctx.close().catch(() => undefined);
    }

    this.micLevel = 0;
    this.tutorLevel = 0;
    this.diagnostics.audioContextState = this.audioContext ? 'running' : 'closed';
    this.diagnostics.playbackQueueStatus = 'idle';
    this.diagnostics.playbackActiveNodes = 0;
  }

  async refreshHealth(): Promise<void> {
    const fetchHealth = this.deps.fetchHealth ?? defaultFetchHealth;
    const checkMic = this.deps.checkMicPermission ?? queryMicPermission;

    const [healthResult, micPerm] = await Promise.all([
      fetchHealth().catch(() => null),
      checkMic().catch(() => 'unknown' as MicPermissionState),
    ]);

    this.diagnostics.micPermission = micPerm;
    if (healthResult && healthResult.ok) {
      this.diagnostics.backendAvailable = 'reachable';
      this.diagnostics.sdkVersion = healthResult.sdkVersion ?? this.diagnostics.sdkVersion;
      if (healthResult.configuredModel && !this.diagnostics.selectedModel) {
        this.diagnostics.selectedModel = healthResult.configuredModel;
      }
      if (!healthResult.hasApiKey) {
        this.diagnostics.lastSanitizedError = 'Backend reports GEMINI_API_KEY is missing in .env.';
      }
    } else {
      this.diagnostics.backendAvailable = 'unreachable';
    }
    this.emit();
  }

  async startCall(
    personalization?: PersonalizationPayload,
    auth?: { mode: 'guest' | 'authenticated'; authToken?: string | null },
    options?: { requireMic?: boolean; modality?: InteractionModality; videoActive?: boolean }
  ): Promise<void> {
    const requireMic = options?.requireMic !== false;
    // Prevent duplicate sessions while a call is already starting or active.
    if (
      this.state === 'CONNECTING' ||
      this.state === 'READY' ||
      this.state === 'GREETING' ||
      this.state === 'LISTENING' ||
      this.state === 'THINKING' ||
      this.state === 'SPEAKING' ||
      this.state === 'INTERRUPTED'
    ) {
      return;
    }

    this.cleanupResources();
    this.epoch += 1;
    const myEpoch = this.epoch;

    this.transcripts = [];
    this.micMuted = false;
    this.micInitialized = false;
    this.greetingRequestedAt = null;
    this.wsConnectStartedAt = Date.now();
    this.turnSpeechFirstChunkAt = null;
    this.userSpeechAt = null;
    this.responseLatencySamples = [];
    this.lastLevelEmitAt = 0;
    this.pendingTurnComplete = false;
    this.activeTurnId = 1;
    this.callStartedAt = Date.now();
    this.analyticsVideoUsed = Boolean(options?.videoActive);
    this.analyticsModality =
      options?.modality ?? (requireMic ? (this.analyticsVideoUsed ? 'video' : 'voice') : 'text');
    this.analyticsSession?.dispose();
    this.analyticsSession = new SpeechAnalyticsSession(this.callStartedAt, {
      useWorker: this.deps.analyticsUseWorker,
    });
    this.analyticsSession.setModalityContext({
      mode: this.analyticsModality,
      videoActive: this.analyticsVideoUsed,
    });
    this.connectionStatus = 'connecting';
    this.diagnostics = {
      ...createInitialDiagnostics(),
      backendAvailable: this.diagnostics.backendAvailable,
      sdkVersion: this.diagnostics.sdkVersion,
      micPermission: this.diagnostics.micPermission,
      sessionConnectionStatus: 'connecting',
      conversationState: 'CONNECTING',
    };
    this.setState('CONNECTING');

    // Step 1: Synchronously initialize and resume AudioContext inside user gesture.
    try {
      const ctx = this.deps.createAudioContext
        ? this.deps.createAudioContext()
        : (new AudioContext() as unknown as AudioContextLike);
      this.audioContext = ctx;
      this.diagnostics.audioContextState = ctx.state;
      await ctx.resume();
      if (myEpoch !== this.epoch) return;
      this.diagnostics.audioContextState = ctx.state;
    } catch (err) {
      if (myEpoch !== this.epoch) return;
      this.failSession(
        `Audio playback could not be initialized: ${err instanceof Error ? err.message : String(err)}`
      );
      return;
    }

    // Step 2: Create audio player and initialize microphone capture (verifies permission upfront).
    const ctx = this.audioContext!;
    this.player = this.deps.createAudioPlayer
      ? this.deps.createAudioPlayer(ctx, {
          onQueueChange: (status, activeNodes) => {
            if (myEpoch !== this.epoch) return;
            this.diagnostics.playbackQueueStatus = status;
            this.diagnostics.playbackActiveNodes = activeNodes;
            this.syncAnalyticsState();
            this.emit();
          },
          onLevel: (rms) => {
            if (myEpoch !== this.epoch) return;
            this.tutorLevel = rms;
            this.emitLevelThrottled();
          },
          onDrain: () => {
            if (myEpoch !== this.epoch) return;
            this.handlePlaybackDrained();
          },
        })
      : createBrowserAudioPlayer(ctx as unknown as AudioContext, {
          onQueueChange: (status, activeNodes) => {
            if (myEpoch !== this.epoch) return;
            this.diagnostics.playbackQueueStatus = status;
            this.diagnostics.playbackActiveNodes = activeNodes;
            this.syncAnalyticsState();
            this.emit();
          },
          onLevel: (rms) => {
            if (myEpoch !== this.epoch) return;
            this.tutorLevel = rms;
            this.emitLevelThrottled();
          },
          onDrain: () => {
            if (myEpoch !== this.epoch) return;
            this.handlePlaybackDrained();
          },
        });

    if (requireMic) {
      const ok = await this.initMicrophoneForEpoch(myEpoch, ctx);
      if (!ok) return;
    } else {
      this.diagnostics.micPermission = 'unknown';
      this.emit();
    }

    // Step 3: Connect browser WebSocket to Node.js backend relay with bounded deadline.
    const connectTimeoutMs = this.deps.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    this.connectTimer = setTimeout(() => {
      if (myEpoch !== this.epoch) return;
      if (this.state === 'CONNECTING') {
        this.failSession(
          'Timed out connecting to the backend and AI Live session. Verify the backend is running and network is available.'
        );
      }
    }, connectTimeoutMs);

    const wsUrl = (this.deps.getWsUrl ?? defaultWsUrl)();
    let ws: WebSocketLike;
    this.wsConnectStartedAt = Date.now();
    try {
      ws = this.deps.createWebSocket
        ? this.deps.createWebSocket(wsUrl)
        : (new WebSocket(wsUrl) as unknown as WebSocketLike);
      this.ws = ws;
    } catch (err) {
      if (myEpoch !== this.epoch) return;
      this.failSession(`Unable to open WebSocket connection: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }

    ws.onopen = () => {
      if (myEpoch !== this.epoch) return;
      this.diagnostics.backendAvailable = 'reachable';
      if (this.wsConnectStartedAt !== null) {
        this.diagnostics.wsConnectMs = Date.now() - this.wsConnectStartedAt;
      }
      const payload: Record<string, unknown> = { type: 'start' };
      if (personalization) {
        payload.personalization = personalization;
      }
      if (auth) {
        payload.mode = auth.mode;
        if (auth.authToken) {
          payload.authToken = auth.authToken;
        }
      }
      ws.send(JSON.stringify(payload));
      this.emit();
    };

    ws.onmessage = (event) => {
      if (myEpoch !== this.epoch) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data) as ServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(myEpoch, msg);
    };

    ws.onerror = () => {
      if (myEpoch !== this.epoch) return;
      this.diagnostics.backendAvailable = 'unreachable';
      this.failSession('Backend WebSocket connection failed. Ensure the ENE server is running.');
    };

    ws.onclose = (ev) => {
      if (myEpoch !== this.epoch) return;
      if (this.state === 'ENDED' || this.state === 'IDLE' || this.state === 'ERROR') {
        return;
      }
      const detail = ev?.reason ? ` (${ev.reason})` : '';
      this.failSession(`Connection closed unexpectedly${detail}.`);
    };
  }

  private handleMicChunk(myEpoch: number, base64Pcm: string, rms = 0, pcmBuffer?: ArrayBuffer) {
    if (myEpoch !== this.epoch) return;
    if (this.micMuted || !this.ws || this.ws.readyState !== 1) return;
    if (!this.diagnostics.providerReady) return;
    if (
      this.state !== 'READY' &&
      this.state !== 'GREETING' &&
      this.state !== 'LISTENING' &&
      this.state !== 'THINKING' &&
      this.state !== 'SPEAKING' &&
      this.state !== 'INTERRUPTED'
    ) {
      return;
    }

    const buffered = typeof this.ws.bufferedAmount === 'number' ? this.ws.bufferedAmount : 0;
    this.diagnostics.wsBufferedBytes = buffered;
    if (buffered > MAX_WS_BUFFERED_BYTES) {
      this.diagnostics.droppedInputChunks = (this.diagnostics.droppedInputChunks ?? 0) + 1;
      if (pcmBuffer) {
        this.analyticsSession?.ingestMicChunk(pcmBuffer, rms);
      }
      return;
    }

    if (this.turnSpeechFirstChunkAt === null && this.state === 'LISTENING' && rms >= 0.018) {
      this.turnSpeechFirstChunkAt = Date.now();
    }

    this.ws.send(
      JSON.stringify({
        type: 'audio',
        data: base64Pcm,
        mimeType: 'audio/pcm;rate=16000',
      })
    );
    this.diagnostics.inputChunksSent += 1;
    if (pcmBuffer) {
      this.analyticsSession?.ingestMicChunk(pcmBuffer, rms);
    }
  }

  private handleServerMessage(myEpoch: number, msg: ServerMessage) {
    if (myEpoch !== this.epoch) return;

    switch (msg.type) {
      case 'session_info': {
        this.diagnostics.sessionId = msg.sessionId;
        this.diagnostics.selectedModel = msg.model;
        this.diagnostics.sdkVersion = msg.sdkVersion;
        this.diagnostics.tutorId = msg.tutorId ?? null;
        this.diagnostics.tutorName = msg.tutorName ?? null;
        this.diagnostics.voiceName = msg.voiceName ?? null;
        this.diagnostics.modelResolutionMs = msg.modelResolutionMs ?? null;
        this.emit();
        break;
      }

      case 'provider_event': {
        this.diagnostics.lastProviderEvent = `${msg.event} @ ${new Date(msg.timestamp).toLocaleTimeString()}`;
        this.emit();
        break;
      }

      case 'provider_ready': {
        if (this.connectTimer) {
          clearTimeout(this.connectTimer);
          this.connectTimer = null;
        }
        this.connectionStatus = 'connected';
        this.diagnostics.sessionConnectionStatus = 'connected';
        this.diagnostics.providerReady = true;
        this.diagnostics.selectedModel = msg.model;
        this.mic?.setTransmitting(true);
        if (msg.resumed) {
          this.setState('LISTENING');
        } else {
          this.setState('READY');
        }
        break;
      }

      case 'reconnecting': {
        this.connectionStatus = 'connecting';
        this.diagnostics.sessionConnectionStatus = 'connecting';
        this.diagnostics.providerReady = false;
        this.diagnostics.lastProviderEvent = `reconnecting (${msg.attempt}/${msg.maxAttempts})`;
        this.mic?.setTransmitting(false);
        this.setState('CONNECTING');
        break;
      }

      case 'greeting_requested': {
        if (this.diagnostics.greetingRequested) return;
        this.diagnostics.greetingRequested = true;
        this.greetingRequestedAt = Date.now();
        const greetingTimeoutMs = this.deps.greetingTimeoutMs ?? DEFAULT_GREETING_TIMEOUT_MS;
        this.greetingTimer = setTimeout(() => {
          if (myEpoch !== this.epoch) return;
          if (!this.diagnostics.firstGreetingAudioReceived && this.state === 'GREETING') {
            this.failSession('Timed out waiting for the tutor greeting audio.');
          }
        }, greetingTimeoutMs);
        this.setState('GREETING');
        break;
      }

      case 'audio': {
        if (this.greetingTimer) {
          clearTimeout(this.greetingTimer);
          this.greetingTimer = null;
        }
        if (this.responseTimer) {
          clearTimeout(this.responseTimer);
          this.responseTimer = null;
        }
        if (this.interruptedTimer) {
          clearTimeout(this.interruptedTimer);
          this.interruptedTimer = null;
        }

        if (!this.diagnostics.firstGreetingAudioReceived) {
          this.diagnostics.firstGreetingAudioReceived = true;
          if (this.greetingRequestedAt !== null) {
            this.diagnostics.greetingLatencyMs = Date.now() - this.greetingRequestedAt;
          }
        } else if (this.userSpeechAt !== null) {
          const latency = Date.now() - this.userSpeechAt;
          this.diagnostics.lastResponseLatencyMs = latency;
          this.responseLatencySamples.push(latency);
          const avg = Math.round(
            this.responseLatencySamples.reduce((a, b) => a + b, 0) /
              this.responseLatencySamples.length
          );
          this.diagnostics.avgResponseLatencyMs = avg;
          this.analyticsSession?.recordResponseLatency(latency);
          this.userSpeechAt = null;
        }

        // Mark any pending user utterance finalized cleanly once tutor starts responding
        this.transcripts = finalizeTurnTranscripts(this.transcripts, msg.turnId, { role: 'user' });
        this.turnSpeechFirstChunkAt = null;
        this.activeTurnId = msg.turnId;
        this.pendingTurnComplete = false;
        this.diagnostics.outputChunksReceived += 1;
        this.player?.enqueue(msg.data, msg.sampleRate);
        if (this.state !== 'SPEAKING') {
          this.setState('SPEAKING');
        } else {
          this.emitLevelThrottled();
        }
        break;
      }

      case 'transcript': {
        if (msg.role === 'tutor') {
          this.transcripts = finalizeTurnTranscripts(this.transcripts, msg.turnId, {
            role: 'user',
          });
        }
        this.transcripts = appendTranscriptDelta(this.transcripts, {
          role: msg.role,
          delta: msg.delta,
          finished: msg.finished,
          turnId: msg.turnId,
          timestamp: Date.now(),
        });

        if (msg.role === 'user') {
          const now = Date.now();
          if (this.turnSpeechFirstChunkAt !== null && this.diagnostics.firstPartialTranscriptMs === null) {
            this.diagnostics.firstPartialTranscriptMs = Math.max(0, now - this.turnSpeechFirstChunkAt);
          }
          this.userSpeechAt = now;
          if (msg.finished && this.state === 'LISTENING') {
            this.enterThinking(myEpoch);
            return;
          }
        }
        this.emit();
        break;
      }

      case 'interrupted': {
        if (this.responseTimer) {
          clearTimeout(this.responseTimer);
          this.responseTimer = null;
        }
        this.pendingTurnComplete = false;
        this.player?.interrupt();
        this.transcripts = finalizeTurnTranscripts(this.transcripts, msg.turnId, { interrupted: true });
        this.setState('INTERRUPTED');

        const pulseMs = this.deps.interruptedPulseMs ?? DEFAULT_INTERRUPTED_PULSE_MS;
        this.interruptedTimer = setTimeout(() => {
          if (myEpoch !== this.epoch) return;
          if (this.state === 'INTERRUPTED') {
            this.setState('LISTENING');
          }
        }, pulseMs);
        break;
      }

      case 'turn_complete': {
        if (this.responseTimer) {
          clearTimeout(this.responseTimer);
          this.responseTimer = null;
        }
        this.transcripts = finalizeTurnTranscripts(this.transcripts, msg.turnId);
        this.pendingTurnComplete = true;

        const queueStatus = this.player?.getStatus();
        if (!queueStatus || queueStatus.activeNodes === 0) {
          this.pendingTurnComplete = false;
          if (this.state === 'SPEAKING' || this.state === 'GREETING' || this.state === 'THINKING' || this.state === 'READY') {
            this.setState('LISTENING');
          } else {
            this.emit();
          }
        } else {
          this.emit();
        }
        break;
      }

      case 'error': {
        this.failSession(msg.message);
        break;
      }
    }
  }

  private enterThinking(myEpoch: number) {
    if (this.responseTimer) {
      clearTimeout(this.responseTimer);
    }
    const responseTimeoutMs = this.deps.responseTimeoutMs ?? DEFAULT_RESPONSE_TIMEOUT_MS;
    this.responseTimer = setTimeout(() => {
      if (myEpoch !== this.epoch) return;
      if (this.state === 'THINKING') {
        this.failSession('Tutor response timed out after user speech.');
      }
    }, responseTimeoutMs);
    this.setState('THINKING');
  }

  private handlePlaybackDrained() {
    if (this.pendingTurnComplete && this.state === 'SPEAKING') {
      this.pendingTurnComplete = false;
      this.setState('LISTENING');
    }
  }

  private failSession(sanitizedMessage: string) {
    if (this.state === 'ENDED' || this.state === 'IDLE') return;
    this.epoch += 1;
    this.cleanupResources();
    this.connectionStatus = 'error';
    this.diagnostics.sessionConnectionStatus = 'error';
    this.diagnostics.providerReady = false;
    this.diagnostics.lastSanitizedError = sanitizedMessage;
    this.setState('ERROR');
  }

  private async initMicrophoneForEpoch(myEpoch: number, ctx: AudioContextLike): Promise<boolean> {
    if (this.micInitialized && this.mic) {
      return true;
    }

    const mic = this.deps.createMicCapture
      ? this.deps.createMicCapture(ctx, {
          onChunk: (base64Pcm, rms, pcmBuffer) => this.handleMicChunk(myEpoch, base64Pcm, rms, pcmBuffer),
          onLevel: (rms) => {
            if (myEpoch !== this.epoch) return;
            this.micLevel = rms;
            this.emitLevelThrottled();
          },
          onError: (err) => {
            if (myEpoch !== this.epoch) return;
            this.failSession(err.message);
          },
        })
      : createBrowserMicCapture(ctx as unknown as AudioContext, {
          onChunk: (base64Pcm, rms, pcmBuffer) => this.handleMicChunk(myEpoch, base64Pcm, rms, pcmBuffer),
          onLevel: (rms) => {
            if (myEpoch !== this.epoch) return;
            this.micLevel = rms;
            this.emitLevelThrottled();
          },
          onError: (err) => {
            if (myEpoch !== this.epoch) return;
            this.failSession(err.message);
          },
        });

    this.mic = mic;

    try {
      await mic.start();
      if (myEpoch !== this.epoch) {
        mic.stop();
        return false;
      }
      this.micInitialized = true;
      this.diagnostics.micPermission = 'granted';
      this.analyticsSession?.setModalityContext({ micPermissionGranted: true });
      mic.setMuted(this.micMuted);
      if (this.diagnostics.providerReady) {
        mic.setTransmitting(true);
      }
      this.emit();
      return true;
    } catch (err) {
      if (myEpoch !== this.epoch) return false;
      this.mic = null;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
        this.diagnostics.micPermission = 'denied';
      }
      this.failSession(msg);
      return false;
    }
  }

  async enableMicrophone(): Promise<boolean> {
    if (this.micInitialized && this.mic) {
      this.mic.setTransmitting(this.diagnostics.providerReady);
      return true;
    }
    if (!this.audioContext) {
      return false;
    }
    return this.initMicrophoneForEpoch(this.epoch, this.audioContext);
  }

  toggleMute(): boolean {
    this.micMuted = !this.micMuted;
    this.diagnostics.micMuted = this.micMuted;
    this.mic?.setMuted(this.micMuted);
    if (this.micMuted) {
      this.micLevel = 0;
      if (this.ws && this.ws.readyState === 1 && this.diagnostics.providerReady) {
        try {
          this.ws.send(JSON.stringify({ type: 'audio_end' }));
        } catch {
          // Ignore non-fatal audio_end send error
        }
      }
    }
    this.syncAnalyticsState();
    this.emit();
    return this.micMuted;
  }

  sendTextMessage(rawText: string): boolean {
    const clean = rawText.trim();
    if (!clean || !this.ws || this.ws.readyState !== 1 || !this.diagnostics.providerReady) {
      return false;
    }
    if (
      this.state !== 'READY' &&
      this.state !== 'GREETING' &&
      this.state !== 'LISTENING' &&
      this.state !== 'THINKING' &&
      this.state !== 'SPEAKING' &&
      this.state !== 'INTERRUPTED'
    ) {
      return false;
    }
    this.userSpeechAt = Date.now();
    this.ws.send(JSON.stringify({ type: 'text', text: clean }));
    this.enterThinking(this.epoch);
    return true;
  }

  sendVideoFrame(base64Jpeg: string): boolean {
    if (!base64Jpeg || !this.ws || this.ws.readyState !== 1 || !this.diagnostics.providerReady) {
      return false;
    }
    if (
      this.state !== 'READY' &&
      this.state !== 'GREETING' &&
      this.state !== 'LISTENING' &&
      this.state !== 'THINKING' &&
      this.state !== 'SPEAKING' &&
      this.state !== 'INTERRUPTED'
    ) {
      return false;
    }
    this.ws.send(
      JSON.stringify({
        type: 'video',
        data: base64Jpeg,
        mimeType: 'image/jpeg',
        visualAwarenessEnabled: true,
      })
    );
    this.diagnostics.videoFramesSent = (this.diagnostics.videoFramesSent ?? 0) + 1;
    this.analyticsSession?.setModalityContext({ videoActive: true, mode: 'multimodal' });
    this.emit();
    return true;
  }

  setAnalyticsModality(opts: { mode?: InteractionModality; videoActive?: boolean }): void {
    if (opts.mode) {
      this.analyticsModality = opts.mode;
    }
    if (typeof opts.videoActive === 'boolean') {
      this.analyticsVideoUsed = this.analyticsVideoUsed || opts.videoActive;
    }
    this.analyticsSession?.setModalityContext(opts);
  }

  finalizeAnalytics(meta: {
    tutorId: string;
    nativeLanguage: string;
    participantId: string | null;
    learnerIdPresent: boolean;
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    studyConsent: boolean;
    endedAtMs?: number;
  }): SessionAnalyticsRecord | null {
    if (!this.analyticsSession) return null;
    const record = this.analyticsSession.finalize({
      sessionId: this.diagnostics.sessionId || `sess-${this.callStartedAt ?? Date.now()}`,
      endedAtMs: meta.endedAtMs ?? Date.now(),
      tutorId: meta.tutorId,
      nativeLanguage: meta.nativeLanguage,
      participantId: meta.participantId,
      learnerIdPresent: meta.learnerIdPresent,
      transcripts: this.transcripts,
      transcriptConsent: meta.transcriptConsent,
      analyticsConsent: meta.analyticsConsent,
      studyConsent: meta.studyConsent,
    });
    this.analyticsSession = null;
    return record;
  }

  async setSpeakerSinkId(deviceId: string): Promise<boolean> {
    const ctx = this.audioContext as (AudioContextLike & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (!ctx || typeof ctx.setSinkId !== 'function') {
      return false;
    }
    await ctx.setSinkId(deviceId);
    return true;
  }

  endCall(): void {
    if (this.state === 'IDLE' || this.state === 'ENDED') return;
    this.epoch += 1;
    this.transcripts = finalizeTurnTranscripts(this.transcripts, this.activeTurnId);
    this.cleanupResources();
    this.connectionStatus = 'disconnected';
    this.diagnostics.sessionConnectionStatus = 'disconnected';
    this.diagnostics.providerReady = false;
    this.setState('ENDED');
  }

  buildDiagnosticReport(): string {
    const safeReport = {
      generatedAt: new Date().toISOString(),
      diagnostics: {
        ...this.diagnostics,
      },
      transcriptTurnCount: this.transcripts.length,
    };
    return JSON.stringify(safeReport, null, 2);
  }

  dispose(): void {
    this.epoch += 1;
    this.analyticsSession?.dispose();
    this.analyticsSession = null;
    this.cleanupResources();
    this.listeners.clear();
  }
}
