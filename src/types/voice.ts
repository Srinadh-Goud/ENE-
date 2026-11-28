export type ConversationState =
  | 'IDLE'
  | 'CONNECTING'
  | 'READY'
  | 'GREETING'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'ERROR'
  | 'ENDED';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

export type TranscriptRole = 'user' | 'tutor';

export interface TranscriptEntry {
  id: string;
  turnId: number;
  role: TranscriptRole;
  text: string;
  finalized: boolean;
  interrupted?: boolean;
  timestamp: number;
}

export interface RuntimeDiagnostics {
  backendAvailable: 'unknown' | 'reachable' | 'unreachable';
  providerReady: boolean;
  selectedModel: string | null;
  sdkVersion: string | null;
  sessionConnectionStatus: ConnectionStatus;
  greetingRequested: boolean;
  firstGreetingAudioReceived: boolean;
  greetingLatencyMs: number | null;
  micPermission: MicPermissionState;
  audioContextState: AudioContextState | 'uninitialized';
  inputChunksSent: number;
  outputChunksReceived: number;
  playbackQueueStatus: 'idle' | 'playing';
  playbackActiveNodes: number;
  conversationState: ConversationState;
  lastProviderEvent: string | null;
  lastSanitizedError: string | null;
  lastResponseLatencyMs: number | null;
  micMuted: boolean;
  sessionId: string | null;
  tutorId?: string | null;
  tutorName?: string | null;
  voiceName?: string | null;
  videoFramesSent?: number;
  wsConnectMs?: number | null;
  modelResolutionMs?: number | null;
  firstPartialTranscriptMs?: number | null;
  avgResponseLatencyMs?: number | null;
  droppedInputChunks?: number;
  wsBufferedBytes?: number;
  chunkCadenceMs?: number;
}

export interface ControllerSnapshot {
  state: ConversationState;
  connectionStatus: ConnectionStatus;
  transcripts: TranscriptEntry[];
  diagnostics: RuntimeDiagnostics;
  micLevel: number;
  tutorLevel: number;
  callStartedAt: number | null;
}

export type ServerMessage =
  | {
      type: 'session_info';
      sessionId: string;
      model: string;
      sdkVersion: string;
      tutorId?: string;
      tutorName?: string;
      voiceName?: string;
      modelResolutionMs?: number | null;
    }
  | { type: 'provider_ready'; model: string; setupLatencyMs: number | null; resumed?: boolean }
  | { type: 'reconnecting'; attempt: number; maxAttempts: number; reason: string }
  | { type: 'greeting_requested'; timestamp: number }
  | { type: 'audio'; data: string; sampleRate: number; turnId: number }
  | { type: 'transcript'; role: TranscriptRole; delta: string; finished: boolean; turnId: number }
  | { type: 'interrupted'; turnId: number }
  | { type: 'turn_complete'; turnId: number; hadAudio?: boolean; generationComplete: boolean; waitingForInput: boolean }
  | { type: 'provider_event'; event: string; timestamp: number }
  | { type: 'error'; code: string; message: string; retryable: boolean };
