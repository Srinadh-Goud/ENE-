import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, Modality } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

export const DEFAULT_OUTPUT_SAMPLE_RATE = 24000;

/**
 * Load environment variables from the workspace .env file without overriding
 * already-set non-empty environment variables, and never log secret values.
 */
export function loadEnvironment(cwd = PROJECT_ROOT) {
  const envPath = path.join(cwd, '.env');
  dotenv.config({ path: envPath, override: false });
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const configuredModel = (process.env.GEMINI_LIVE_MODEL || '').trim() || null;
  const port = Number.parseInt(process.env.PORT || '3001', 10);
  const apiVersion = (process.env.GEMINI_API_VERSION || '').trim() || null;

  return {
    envPath,
    hasApiKey: apiKey.length > 0,
    apiKey,
    configuredModel,
    apiVersion,
    port: Number.isFinite(port) && port > 0 ? port : 3001,
  };
}

/**
 * Strip API keys, query tokens, and sensitive auth substrings from error text.
 */
export function sanitizeErrorMessage(err) {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? 'Unknown error');
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED_API_KEY]')
    .replace(/sb_(?:secret|publishable)_[0-9A-Za-z\-_]{8,}/g, '[REDACTED_SUPABASE_KEY]')
    .replace(/eyJ[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+/g, '[REDACTED_JWT]')
    .replace(/([?&](?:key|access_token)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]');
}

/**
 * Parse sample rate from an audio MIME type like "audio/pcm;rate=24000".
 */
export function parsePcmSampleRate(mimeType, fallback = DEFAULT_OUTPUT_SAMPLE_RATE) {
  if (typeof mimeType !== 'string') return fallback;
  const match = mimeType.match(/rate=(\d+)/i);
  if (!match) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Wrap raw 16-bit little-endian PCM bytes in a standard RIFF/WAVE header.
 */
export function pcm16ToWavBuffer(pcmBuffer, sampleRate = DEFAULT_OUTPUT_SAMPLE_RATE, channels = 1) {
  const byteLength = pcmBuffer.length;
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(36 + byteLength, 4);
  header.write('WAVE', 8, 4, 'ascii');
  header.write('fmt ', 12, 4, 'ascii');
  header.writeUInt32LE(16, 16); // PCM format chunk size
  header.writeUInt16LE(1, 20); // PCM linear quantization
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 4, 'ascii');
  header.writeUInt32LE(byteLength, 40);

  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Normalize model resource name ("models/foo" -> "foo").
 */
export function normalizeModelName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/^models\//, '').trim();
}

/**
 * Rank accessible models that declare bidiGenerateContent support, preferring
 * native-audio / live models first.
 */
export function selectLiveModelCandidates(models, preferredModel = null) {
  const bidiModels = (models || [])
    .filter((m) =>
      Array.isArray(m.supportedActions) &&
      m.supportedActions.some((action) => String(action).toLowerCase() === 'bidigeneratecontent')
    )
    .map((m) => ({
      id: normalizeModelName(m.name),
      displayName: m.displayName || normalizeModelName(m.name),
      supportedActions: m.supportedActions || [],
    }));

  const scoreModel = (id) => {
    const lower = id.toLowerCase();
    let score = 0;
    if (lower.includes('native-audio')) score += 100;
    if (lower.includes('live')) score += 50;
    if (lower.includes('flash')) score += 20;
    if (lower.includes('gemini-2.5')) score += 10;
    if (lower.includes('gemini-3')) score += 15;
    return score;
  };

  bidiModels.sort((a, b) => scoreModel(b.id) - scoreModel(a.id));

  if (preferredModel) {
    const normalizedPreferred = normalizeModelName(preferredModel);
    const matching = bidiModels.find((m) => m.id === normalizedPreferred);
    const others = bidiModels.filter((m) => m.id !== normalizedPreferred);
    if (matching) {
      return {
        preferredVerified: true,
        candidates: [matching, ...others],
        allBidiModels: bidiModels,
      };
    }
    return {
      preferredVerified: false,
      candidates: [{ id: normalizedPreferred, displayName: normalizedPreferred, supportedActions: [] }, ...bidiModels],
      allBidiModels: bidiModels,
    };
  }

  return {
    preferredVerified: bidiModels.length > 0,
    candidates: bidiModels,
    allBidiModels: bidiModels,
  };
}

/**
 * Create a GoogleGenAI client for the Gemini Developer API.
 */
export function createGenAIClient(apiKey, apiVersion = null) {
  const opts = { apiKey };
  if (apiVersion) {
    opts.httpOptions = { apiVersion };
  }
  return new GoogleGenAI(opts);
}

/**
 * Query models.list() with the configured credentials to verify auth and discover Live models.
 */
export async function discoverLiveModels({ apiKey, apiVersion = null, preferredModel = null }) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing.');
  }
  const ai = createGenAIClient(apiKey, apiVersion);
  const pager = await ai.models.list({ config: { pageSize: 100 } });
  const models = [];
  for await (const model of pager) {
    models.push(model);
  }
  return {
    totalModels: models.length,
    ...selectLiveModelCandidates(models, preferredModel),
  };
}

/**
 * Check if a local TCP port can be bound on the given host.
 */
export function checkPortAvailability(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', (err) => {
      resolve({
        port,
        available: false,
        code: err.code || 'UNKNOWN',
        error: sanitizeErrorMessage(err),
      });
    });
    server.once('listening', () => {
      server.close(() => {
        resolve({ port, available: true });
      });
    });
    server.listen(port, host);
  });
}

/**
 * Establish a minimal Gemini Live session, wait for setupComplete, request a short
 * spoken greeting, capture real PCM audio, save a playable WAV file, and close cleanly.
 */
export async function runLiveSmokeTest({
  apiKey,
  model,
  apiVersion = null,
  outputPath = path.join(PROJECT_ROOT, 'smoke-output', 'greeting.wav'),
  timeoutMs = 20000,
}) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing.');
  }
  if (!model) {
    throw new Error('No native audio Live model specified or discovered.');
  }

  const ai = createGenAIClient(apiKey, apiVersion);
  const startTime = Date.now();
  const audioChunks = [];
  const textFragments = [];
  let outputSampleRate = DEFAULT_OUTPUT_SAMPLE_RATE;
  let openAt = null;
  let setupAt = null;
  let firstAudioAt = null;
  let turnCompleteAt = null;
  let session = null;
  let settled = false;

  return new Promise((resolve, reject) => {
    const cleanupAndResolve = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        session?.close();
      } catch {
        // Ignore close errors after completion
      }
      resolve(result);
    };

    const cleanupAndReject = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        session?.close();
      } catch {
        // Ignore close errors after failure
      }
      reject(err instanceof Error ? err : new Error(sanitizeErrorMessage(err)));
    };

    const timer = setTimeout(() => {
      const stage = !openAt
        ? 'websocket_open'
        : !setupAt
          ? 'setup_complete'
          : !firstAudioAt
            ? 'first_audio'
            : 'turn_complete';
      cleanupAndReject(new Error(`Timed out after ${timeoutMs}ms waiting for ${stage} (model: ${model}).`));
    }, timeoutMs);

    ai.live
      .connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction:
            'You are ENE, a friendly AI English communication companion. Keep your greeting warm, natural, and under two short sentences.',
        },
        callbacks: {
          onopen: () => {
            openAt = Date.now();
          },
          onmessage: async (message) => {
            try {
              if (message.setupComplete && !setupAt) {
                setupAt = Date.now();
                session.sendClientContent({
                  turns: [
                    {
                      role: 'user',
                      parts: [
                        {
                          text: 'Greet an English learner who just joined a voice call in one or two short, friendly sentences.',
                        },
                      ],
                    },
                  ],
                  turnComplete: true,
                });
                return;
              }

              const parts = message.serverContent?.modelTurn?.parts || [];
              for (const part of parts) {
                if (part.inlineData?.data && String(part.inlineData.mimeType || '').startsWith('audio/')) {
                  if (!firstAudioAt) {
                    firstAudioAt = Date.now();
                  }
                  outputSampleRate = parsePcmSampleRate(part.inlineData.mimeType, outputSampleRate);
                  audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                }
                if (typeof part.text === 'string' && part.text.trim()) {
                  textFragments.push(part.text.trim());
                }
              }

              if (message.serverContent?.outputTranscription?.text) {
                textFragments.push(message.serverContent.outputTranscription.text);
              }

              if (message.serverContent?.turnComplete || message.serverContent?.generationComplete) {
                turnCompleteAt = Date.now();
                const pcmBuffer = Buffer.concat(audioChunks);
                if (pcmBuffer.length === 0) {
                  cleanupAndReject(new Error(`Model ${model} completed turn without returning audio bytes.`));
                  return;
                }
                await fs.mkdir(path.dirname(outputPath), { recursive: true });
                const wavBuffer = pcm16ToWavBuffer(pcmBuffer, outputSampleRate, 1);
                await fs.writeFile(outputPath, wavBuffer);

                const durationSeconds = Number((pcmBuffer.length / (outputSampleRate * 2)).toFixed(2));
                cleanupAndResolve({
                  model,
                  outputPath,
                  sampleRate: outputSampleRate,
                  audioBytes: pcmBuffer.length,
                  wavBytes: wavBuffer.length,
                  durationSeconds,
                  chunkCount: audioChunks.length,
                  textPreview: textFragments.join(' ').trim() || null,
                  timingsMs: {
                    total: turnCompleteAt - startTime,
                    open: openAt ? openAt - startTime : null,
                    setup: setupAt ? setupAt - startTime : null,
                    firstAudioAfterSetup: firstAudioAt && setupAt ? firstAudioAt - setupAt : null,
                    turnCompleteAfterSetup: setupAt ? turnCompleteAt - setupAt : null,
                  },
                });
              }
            } catch (err) {
              cleanupAndReject(err);
            }
          },
          onerror: (errEvent) => {
            const msg = errEvent?.message || errEvent?.error?.message || 'Live WebSocket error';
            cleanupAndReject(new Error(sanitizeErrorMessage(msg)));
          },
          onclose: (closeEvent) => {
            if (!settled) {
              const reason = closeEvent?.reason ? `: ${closeEvent.reason}` : '';
              cleanupAndReject(
                new Error(`Live session closed before audio turn completed (code ${closeEvent?.code ?? 'unknown'}${reason}).`)
              );
            }
          },
        },
      })
      .then((connectedSession) => {
        session = connectedSession;
        if (settled) {
          try {
            session.close();
          } catch {
            // Ignore
          }
        }
      })
      .catch((err) => {
        cleanupAndReject(err);
      });
  });
}
