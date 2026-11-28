import crypto from 'node:crypto';
import { EndSensitivity, Modality, StartSensitivity } from '@google/genai';
import {
  DEFAULT_OUTPUT_SAMPLE_RATE,
  createGenAIClient,
  discoverLiveModels,
  normalizeModelName,
  parsePcmSampleRate,
  sanitizeErrorMessage,
} from './liveProbe.mjs';
import { classifyProviderError } from './errorClassifier.mjs';
import {
  buildGreetingPrompt,
  buildTutorSystemInstruction,
  getTutorProfile,
  sanitizeLearnerProfile,
  sanitizeObservations,
} from '../../shared/personalization.mjs';

export const PHASE_B_SYSTEM_INSTRUCTION = buildTutorSystemInstruction();
export const GREETING_PROMPT = buildGreetingPrompt();

const SETUP_TIMEOUT_MS = 15000;
const GREETING_TIMEOUT_MS = 15000;
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RECONNECT_ATTEMPTS = 2;
const DEFAULT_VAD_SILENCE_MS = 500;
const DEFAULT_VAD_PREFIX_PADDING_MS = 120;

let cachedModelSelection = null;

/**
 * Resolve the verified Live native-audio model.
 * Uses an explicitly configured model immediately (0 ms WAN penalty) and caches
 * discovery results across calls to avoid repeating models.list() lookups.
 */
export async function resolveVerifiedLiveModel({
  apiKey,
  apiVersion = null,
  configuredModel = null,
  skipDirectConfig = false,
}) {
  const direct = !skipDirectConfig && typeof configuredModel === 'string'
    ? normalizeModelName(configuredModel)
    : '';
  if (direct) {
    return direct;
  }

  const now = Date.now();
  if (
    cachedModelSelection &&
    cachedModelSelection.configuredModel === configuredModel &&
    now - cachedModelSelection.resolvedAt < MODEL_CACHE_TTL_MS
  ) {
    return cachedModelSelection.model;
  }

  const discovery = await discoverLiveModels({
    apiKey,
    apiVersion,
    preferredModel: configuredModel,
  });

  if (!discovery.candidates || discovery.candidates.length === 0) {
    throw new Error('No Live-capable (bidiGenerateContent) model is accessible with the configured GEMINI_API_KEY.');
  }

  const selected = discovery.candidates[0].id;
  cachedModelSelection = {
    configuredModel,
    model: selected,
    resolvedAt: now,
  };
  return selected;
}

export function warmLiveModelCache({ apiKey, apiVersion = null, configuredModel = null } = {}) {
  if (!apiKey || configuredModel) return;
  void resolveVerifiedLiveModel({ apiKey, apiVersion, configuredModel }).catch(() => undefined);
}

export function clearResolvedModelCache() {
  cachedModelSelection = null;
}

/**
 * Bridges one browser WebSocket client to one official Gemini Live SDK session.
 * Guarantees at most one greeting per session and strict cleanup on close/stop.
 */
export class LiveSessionBridge {
  constructor({
    ws,
    apiKey,
    apiVersion = null,
    configuredModel = null,
    sdkVersion = '1.52.0',
    connectLive = null,
    resolveModel = resolveVerifiedLiveModel,
    authorizeSession = null,
  }) {
    this.ws = ws;
    this.apiKey = apiKey;
    this.apiVersion = apiVersion;
    this.configuredModel = configuredModel;
    this.sdkVersion = sdkVersion;
    this.connectLive = connectLive;
    this.resolveModel = resolveModel;
    this.authorizeSession = authorizeSession;

    this.sessionId = crypto.randomUUID();
    this.session = null;
    this.model = null;
    this.profile = sanitizeLearnerProfile(null);
    this.observations = [];
    this.educationalMemory = null;
    this.roleplayContext = null;
    this.adaptiveContext = null;
    this.authContext = null;
    this.resumptionHandle = null;
    this.resuming = false;
    this.reconnectAttempts = 0;
    this.closed = false;
    this.started = false;
    this.setupComplete = false;
    this.greetingSent = false;
    this.greetingAudioReceived = false;
    this.turnId = 1;
    this.turnHasAudio = false;
    this.outputSampleRate = DEFAULT_OUTPUT_SAMPLE_RATE;

    this.startedAt = null;
    this.greetingRequestedAt = null;
    this.setupTimer = null;
    this.greetingTimer = null;
    this.maxDurationTimer = null;
  }

  sendJson(payload) {
    if (this.closed || !this.ws || this.ws.readyState !== 1) {
      return;
    }
    this.ws.send(JSON.stringify(payload));
  }

  emitProviderEvent(event) {
    this.sendJson({
      type: 'provider_event',
      event,
      timestamp: Date.now(),
    });
  }

  clearTimers() {
    if (this.setupTimer) {
      clearTimeout(this.setupTimer);
      this.setupTimer = null;
    }
    if (this.greetingTimer) {
      clearTimeout(this.greetingTimer);
      this.greetingTimer = null;
    }
    if (this.maxDurationTimer) {
      clearTimeout(this.maxDurationTimer);
      this.maxDurationTimer = null;
    }
  }

  fail(err, explicitCode = null) {
    if (this.closed) return;
    const classified = classifyProviderError(err);
    const code = explicitCode || classified.code;
    this.sendJson({
      type: 'error',
      code,
      message: classified.message,
      retryable: classified.retryable,
    });
    this.close('error');
  }

  async start() {
    if (this.closed || this.started) return;
    this.started = true;
    this.startedAt = Date.now();

    if (!this.apiKey) {
      this.fail(new Error('GEMINI_API_KEY is missing.'), 'MISSING_API_KEY');
      return;
    }

    if (this.authorizeSession) {
      try {
        const authResult = await this.authorizeSession(this.authContext || {});
        if (this.closed) return;
        if (authResult && authResult.maxDurationMs > 0) {
          this.maxDurationTimer = setTimeout(() => {
            if (!this.closed) {
              this.fail(
                new Error(
                  'Guest session time limit reached. Sign in or create a free account to continue longer sessions.'
                ),
                'GUEST_LIMIT_REACHED'
              );
            }
          }, authResult.maxDurationMs);
        }
      } catch (err) {
        if (this.closed) return;
        const code = err && typeof err === 'object' && 'code' in err ? err.code : 'AUTH_REQUIRED';
        this.sendJson({
          type: 'error',
          code,
          message: err instanceof Error ? err.message : 'Authorization failed.',
          retryable: false,
        });
        this.close('unauthorized');
        return;
      }
    }

    const resolveStart = Date.now();
    try {
      this.model = await this.resolveModel({
        apiKey: this.apiKey,
        apiVersion: this.apiVersion,
        configuredModel: this.configuredModel,
      });
    } catch (err) {
      this.fail(err);
      return;
    }
    const modelResolutionMs = Date.now() - resolveStart;

    if (this.closed) return;

    const tutor = getTutorProfile(this.profile.tutorId);

    this.sendJson({
      type: 'session_info',
      sessionId: this.sessionId,
      model: this.model,
      sdkVersion: this.sdkVersion,
      tutorId: tutor.id,
      tutorName: tutor.name,
      voiceName: tutor.voiceName,
      modelResolutionMs,
    });

    await this.connectProviderSession(null);
  }

  async connectProviderSession(resumeHandle = null) {
    if (this.closed) return;

    const tutor = getTutorProfile(this.profile.tutorId);
    this.setupComplete = false;
    if (this.setupTimer) {
      clearTimeout(this.setupTimer);
    }

    this.setupTimer = setTimeout(() => {
      if (!this.setupComplete && !this.closed) {
        this.fail(
          new Error(`Timed out after ${SETUP_TIMEOUT_MS}ms waiting for Gemini Live setupComplete.`),
          'SETUP_TIMEOUT'
        );
      }
    }, SETUP_TIMEOUT_MS);

    let sessionRef = null;
    const isStaleProvider = () => this.closed || (this.session && sessionRef && this.session !== sessionRef);

    const callbacks = {
      onopen: () => {
        if (isStaleProvider()) return;
        this.emitProviderEvent('websocket_open');
      },
      onmessage: (message) => {
        if (isStaleProvider()) return;
        this.handleProviderMessage(message);
      },
      onerror: (errEvent) => {
        if (isStaleProvider()) return;
        this.emitProviderEvent('provider_error');
        const msg = errEvent?.message || errEvent?.error?.message || 'Gemini Live WebSocket error';
        if (this.resumptionHandle && this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS && !this.resuming) {
          void this.attemptResume('provider_error');
          return;
        }
        this.fail(new Error(msg));
      },
      onclose: (closeEvent) => {
        if (isStaleProvider() || this.resuming) return;
        this.emitProviderEvent('provider_close');
        if (this.resumptionHandle && this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
          void this.attemptResume('provider_close');
          return;
        }
        const code = closeEvent?.code ?? 'unknown';
        const reason = closeEvent?.reason ? `: ${sanitizeErrorMessage(closeEvent.reason)}` : '';
        this.sendJson({
          type: 'error',
          code: 'PROVIDER_CLOSED',
          message: `Gemini Live session closed unexpectedly (code ${code}${reason}).`,
          retryable: true,
        });
        this.close('provider_closed');
      },
    };

    try {
      const vadSilenceMs =
        Number.parseInt(process.env.GEMINI_VAD_SILENCE_MS || String(DEFAULT_VAD_SILENCE_MS), 10) ||
        DEFAULT_VAD_SILENCE_MS;
      const vadPrefixMs =
        Number.parseInt(process.env.GEMINI_VAD_PREFIX_MS || String(DEFAULT_VAD_PREFIX_PADDING_MS), 10) ||
        DEFAULT_VAD_PREFIX_PADDING_MS;

      const config = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: tutor.voiceName,
            },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        realtimeInputConfig: {
          automaticActivityDetection: {
            disabled: false,
            startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
            endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
            prefixPaddingMs: vadPrefixMs,
            silenceDurationMs: vadSilenceMs,
          },
        },
        sessionResumption: resumeHandle ? { handle: resumeHandle } : {},
        contextWindowCompression: { slidingWindow: {} },
        systemInstruction: buildTutorSystemInstruction(
          this.profile,
          this.observations,
          this.educationalMemory,
          this.roleplayContext,
          this.adaptiveContext
        ),
      };

      const session = this.connectLive
        ? await this.connectLive({ model: this.model, config, callbacks })
        : await createGenAIClient(this.apiKey, this.apiVersion).live.connect({
            model: this.model,
            config,
            callbacks,
          });

      sessionRef = session;

      if (this.closed) {
        try {
          session?.close();
        } catch {
          // Ignore close errors for already-aborted sessions
        }
        return;
      }

      this.session = session;
      this.resuming = false;
    } catch (err) {
      this.resuming = false;
      this.fail(err);
    }
  }

  async attemptResume(reason) {
    if (this.closed || this.resuming || !this.resumptionHandle) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.fail(new Error('Maximum automatic session resumption attempts reached.'), 'RECONNECT_EXHAUSTED');
      return;
    }

    this.resuming = true;
    this.reconnectAttempts += 1;
    const handleToUse = this.resumptionHandle;

    this.emitProviderEvent(`resumingSession:${reason}`);
    this.sendJson({
      type: 'reconnecting',
      attempt: this.reconnectAttempts,
      maxAttempts: MAX_RECONNECT_ATTEMPTS,
      reason,
    });

    const oldSession = this.session;
    this.session = null;
    if (oldSession) {
      try {
        oldSession.close();
      } catch {
        // Ignore close errors on old socket
      }
    }

    await this.connectProviderSession(handleToUse);
  }

  handleProviderMessage(message) {
    if (message.sessionResumptionUpdate?.resumable && message.sessionResumptionUpdate?.newHandle) {
      this.resumptionHandle = message.sessionResumptionUpdate.newHandle;
    }

    if (message.setupComplete && !this.setupComplete) {
      this.setupComplete = true;
      const isResumedSession = this.greetingSent;
      if (this.setupTimer) {
        clearTimeout(this.setupTimer);
        this.setupTimer = null;
      }
      this.emitProviderEvent(isResumedSession ? 'setupComplete:resumed' : 'setupComplete');
      this.sendJson({
        type: 'provider_ready',
        model: this.model,
        setupLatencyMs: this.startedAt ? Date.now() - this.startedAt : null,
        resumed: isResumedSession,
      });
      if (!isResumedSession) {
        this.triggerGreetingOnce();
      }
      return;
    }

    if (message.goAway) {
      this.emitProviderEvent(`goAway:${message.goAway.timeLeft || 'soon'}`);
      if (this.resumptionHandle && !this.resuming && this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        void this.attemptResume('goAway');
      }
    }

    const sc = message.serverContent;
    if (!sc) return;

    if (sc.interrupted) {
      this.emitProviderEvent('interrupted');
      this.sendJson({
        type: 'interrupted',
        turnId: this.turnId,
      });
      this.turnId += 1;
      this.turnHasAudio = false;
    }

    if (sc.inputTranscription?.text !== undefined || sc.inputTranscription?.finished) {
      this.emitProviderEvent('inputTranscription');
      this.sendJson({
        type: 'transcript',
        role: 'user',
        delta: sc.inputTranscription.text || '',
        finished: Boolean(sc.inputTranscription.finished),
        turnId: this.turnId,
      });
    }

    if (sc.outputTranscription?.text !== undefined || sc.outputTranscription?.finished) {
      this.emitProviderEvent('outputTranscription');
      this.sendJson({
        type: 'transcript',
        role: 'tutor',
        delta: sc.outputTranscription.text || '',
        finished: Boolean(sc.outputTranscription.finished),
        turnId: this.turnId,
      });
    }

    const parts = sc.modelTurn?.parts || [];
    for (const part of parts) {
      // Never forward internal reasoning (part.thought === true) as spoken text.
      if (part.inlineData?.data && String(part.inlineData.mimeType || '').startsWith('audio/')) {
        this.outputSampleRate = parsePcmSampleRate(part.inlineData.mimeType, this.outputSampleRate);
        this.turnHasAudio = true;

        if (!this.greetingAudioReceived) {
          this.greetingAudioReceived = true;
          if (this.greetingTimer) {
            clearTimeout(this.greetingTimer);
            this.greetingTimer = null;
          }
          this.emitProviderEvent('firstGreetingAudio');
        } else {
          this.emitProviderEvent('audioChunk');
        }

        this.sendJson({
          type: 'audio',
          data: part.inlineData.data,
          sampleRate: this.outputSampleRate,
          turnId: this.turnId,
        });
      }
    }

    if (sc.turnComplete || sc.generationComplete) {
      this.emitProviderEvent(sc.turnComplete ? 'turnComplete' : 'generationComplete');
      const currentTurnId = this.turnId;
      const hadAudio = this.turnHasAudio;
      if (sc.turnComplete) {
        this.turnId += 1;
        this.turnHasAudio = false;
      }
      this.sendJson({
        type: 'turn_complete',
        turnId: currentTurnId,
        hadAudio,
        generationComplete: Boolean(sc.generationComplete),
        waitingForInput: Boolean(sc.waitingForInput),
      });
    }
  }

  triggerGreetingOnce() {
    if (this.closed || !this.setupComplete || !this.session || this.greetingSent) {
      return;
    }
    this.greetingSent = true;
    this.greetingRequestedAt = Date.now();
    this.sendJson({
      type: 'greeting_requested',
      timestamp: this.greetingRequestedAt,
    });

    this.greetingTimer = setTimeout(() => {
      if (!this.greetingAudioReceived && !this.closed) {
        this.fail(
          new Error(`Timed out after ${GREETING_TIMEOUT_MS}ms waiting for initial tutor greeting audio.`),
          'GREETING_TIMEOUT'
        );
      }
    }, GREETING_TIMEOUT_MS);

    try {
      this.session.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [{ text: buildGreetingPrompt(this.profile, this.roleplayContext) }],
          },
        ],
        turnComplete: true,
      });
    } catch (err) {
      this.fail(err);
    }
  }

  handleClientMessage(raw) {
    if (this.closed) return;

    let msg;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
    } catch {
      this.sendJson({
        type: 'error',
        code: 'INVALID_CLIENT_MESSAGE',
        message: 'Invalid JSON payload sent to backend.',
        retryable: false,
      });
      return;
    }

    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'start') {
      if (!this.started) {
        const personalization = msg.personalization && typeof msg.personalization === 'object' ? msg.personalization : {};
        this.profile = sanitizeLearnerProfile(personalization.profile);
        this.observations = sanitizeObservations(personalization.observations);
        this.educationalMemory =
          personalization.educationalMemory && typeof personalization.educationalMemory === 'object'
            ? personalization.educationalMemory
            : null;
        this.roleplayContext =
          personalization.roleplayContext && typeof personalization.roleplayContext === 'object'
            ? personalization.roleplayContext
            : null;
        this.adaptiveContext =
          personalization.adaptiveContext && typeof personalization.adaptiveContext === 'object'
            ? personalization.adaptiveContext
            : null;
        this.authContext = {
          authToken: typeof msg.authToken === 'string' ? msg.authToken : null,
          mode:
            msg.mode === 'authenticated' || (typeof msg.authToken === 'string' && msg.authToken.length > 0)
              ? 'authenticated'
              : 'guest',
        };
      }
      void this.start();
      return;
    }

    if (msg.type === 'audio') {
      if (!this.setupComplete || !this.session) return;
      if (typeof msg.data !== 'string' || msg.data.length === 0) return;
      const mimeType =
        typeof msg.mimeType === 'string' && msg.mimeType.startsWith('audio/pcm')
          ? msg.mimeType
          : 'audio/pcm;rate=16000';
      try {
        this.session.sendRealtimeInput({
          audio: {
            data: msg.data,
            mimeType,
          },
        });
      } catch (err) {
        this.fail(err);
      }
      return;
    }

    if (msg.type === 'audio_end') {
      if (!this.setupComplete || !this.session) return;
      try {
        this.session.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // Ignore non-fatal audio_end error
      }
      return;
    }

    if (msg.type === 'text') {
      if (!this.setupComplete || !this.session) return;
      if (typeof msg.text !== 'string') return;
      const cleanText = msg.text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 1000);
      if (!cleanText) return;
      this.emitProviderEvent('clientText');
      this.sendJson({
        type: 'transcript',
        role: 'user',
        delta: cleanText,
        finished: true,
        turnId: this.turnId,
      });
      try {
        this.session.sendRealtimeInput({ text: cleanText });
      } catch (err) {
        this.fail(err);
      }
      return;
    }

    if (msg.type === 'video') {
      if (!this.setupComplete || !this.session) return;
      if (msg.visualAwarenessEnabled !== true) return;
      if (typeof msg.data !== 'string' || msg.data.length === 0 || msg.data.length > 180000) return;
      const now = Date.now();
      if (this.lastVideoFrameAt && now - this.lastVideoFrameAt < 450) {
        return;
      }
      this.lastVideoFrameAt = now;
      this.emitProviderEvent('videoFrame');
      try {
        this.session.sendRealtimeInput({
          video: {
            data: msg.data,
            mimeType: 'image/jpeg',
          },
        });
      } catch (err) {
        // Non-fatal: keep voice conversation running if a video frame fails
        this.emitProviderEvent('videoFrameSkipped');
      }
      return;
    }

    if (msg.type === 'stop') {
      this.close('client_stop');
    }
  }

  close(reason = 'normal') {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();

    if (this.session) {
      try {
        this.session.close();
      } catch {
        // Ignore close errors during teardown
      }
      this.session = null;
    }

    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) {
      try {
        this.ws.close(1000, reason);
      } catch {
        // Ignore WS close errors
      }
    }
  }
}
