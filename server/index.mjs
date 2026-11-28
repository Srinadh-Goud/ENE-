import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { SlidingWindowRateLimiter } from './auth/guestRateLimiter.mjs';
import {
  AuthError,
  createSupabaseAuthHelper,
  extractBearerToken,
  isResearcherAuthorized,
} from './auth/supabaseServer.mjs';
import { PROJECT_ROOT, loadEnvironment, sanitizeErrorMessage } from './provider/liveProbe.mjs';
import { LiveSessionBridge, warmLiveModelCache } from './provider/liveSessionBridge.mjs';
import { EducationalAnalysisService } from './education/educationalAnalyzer.mjs';
import { LearningPracticeService } from './education/learningPracticeService.mjs';
import { BridgeAndPronunciationService } from './education/bridgeAndPronunciationService.mjs';
import { RoleplayService } from './education/roleplayService.mjs';
import { StudyAssessmentService } from './education/studyAssessmentService.mjs';

const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const MAX_WS_PAYLOAD_BYTES = 256 * 1024;
const MAX_HTTP_BODY_BYTES = 256 * 1024;
const MAX_CONCURRENT_SESSIONS = 20;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, body, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function parseAllowedOrigins() {
  const raw = (process.env.ALLOWED_ORIGINS || process.env.CORS_ORIGIN || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function resolveCorsHeaders(req, allowedOrigins) {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  if (!origin || allowedOrigins.length === 0) return {};
  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
    return {
      'Access-Control-Allow-Origin': allowedOrigins.includes('*') ? '*' : origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      Vary: 'Origin',
    };
  }
  return {};
}

function isOriginPermitted(req, allowedOrigins) {
  if (allowedOrigins.length === 0 || allowedOrigins.includes('*')) return true;
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  if (!origin) return true; // Non-browser clients / health checks
  const host = typeof req.headers?.host === 'string' ? req.headers.host : '';
  if (host && (origin === `http://${host}` || origin === `https://${host}`)) {
    return true;
  }
  return allowedOrigins.includes(origin);
}

async function readJsonBody(req, maxBytes = MAX_HTTP_BODY_BYTES) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new AuthError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds size limit.');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new AuthError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
}

async function readSdkVersion() {
  try {
    const raw = await fs.readFile(
      path.join(PROJECT_ROOT, 'node_modules', '@google', 'genai', 'package.json'),
      'utf8'
    );
    return JSON.parse(raw).version || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function tryServeStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath.split('?')[0];
  const resolved = path.normalize(path.join(DIST_DIR, safePath));
  if (resolved !== DIST_DIR && !resolved.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  try {
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) return false;
    const ext = path.extname(resolved).toLowerCase();
    const content = await fs.readFile(resolved);
    const cacheControl =
      ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=31536000, immutable';
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': cacheControl,
    });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

export async function createAppServer({
  host = null,
  port = null,
  authHelper = null,
  educationalAnalyzer = null,
  learningPracticeService = null,
  bridgePracticeService = null,
  roleplayService = null,
  studyAssessmentService = null,
} = {}) {
  const env = loadEnvironment();
  const listenHost =
    host ?? (process.env.HOST?.trim() || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'));
  const listenPort = port ?? env.port;
  const allowedOrigins = parseAllowedOrigins();
  const sdkVersion = await readSdkVersion();
  const activeBridges = new Set();
  const auth = authHelper ?? createSupabaseAuthHelper();
  const analyzer = educationalAnalyzer ?? new EducationalAnalysisService({ apiKey: env.apiKey, apiVersion: env.apiVersion });
  const practiceService =
    learningPracticeService ?? new LearningPracticeService({ apiKey: env.apiKey, apiVersion: env.apiVersion });
  const bridgeAndPronunciationService =
    bridgePracticeService ??
    new BridgeAndPronunciationService({ apiKey: env.apiKey, apiVersion: env.apiVersion });
  const customRoleplayService =
    roleplayService ?? new RoleplayService({ apiKey: env.apiKey, apiVersion: env.apiVersion });
  const researchAssessmentService =
    studyAssessmentService ?? new StudyAssessmentService({ apiKey: env.apiKey, apiVersion: env.apiVersion });

  const guestLimiter = new SlidingWindowRateLimiter({
    maxRequests: auth.env.guestMaxSessionsPerHour,
    windowMs: 60 * 60 * 1000,
  });
  const userLimiter = new SlidingWindowRateLimiter({
    maxRequests: 30,
    windowMs: 60 * 60 * 1000,
  });
  const guestAnalysisLimiter = new SlidingWindowRateLimiter({
    maxRequests: 10,
    windowMs: 60 * 60 * 1000,
  });
  const userAnalysisLimiter = new SlidingWindowRateLimiter({
    maxRequests: 25,
    windowMs: 60 * 60 * 1000,
  });

  let actualPort = listenPort;

  const server = http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    const urlPath = (req.url || '/').split('?')[0];

    const corsHeaders = resolveCorsHeaders(req, allowedOrigins);
    for (const [hdrKey, hdrVal] of Object.entries(corsHeaders)) {
      res.setHeader(hdrKey, hdrVal);
    }

    if (method === 'OPTIONS') {
      if (allowedOrigins.length > 0 && !isOriginPermitted(req, allowedOrigins)) {
        sendJson(res, 403, { code: 'FORBIDDEN_ORIGIN', error: 'Origin not allowed.' });
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    if (urlPath.startsWith('/api/') && !isOriginPermitted(req, allowedOrigins)) {
      sendJson(res, 403, { code: 'FORBIDDEN_ORIGIN', error: 'Origin not allowed.' });
      return;
    }

    try {
      if (urlPath === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          sdkVersion,
          hasApiKey: env.hasApiKey,
          configuredModel: env.configuredModel,
          activeSessions: activeBridges.size,
          port: actualPort,
          authConfigured: auth.env.authConfigured,
          googleOAuthConfigured: auth.env.googleOAuthConfigured,
          adminConfigured: auth.env.adminConfigured,
          guestLimits: {
            maxSessionsPerHour: auth.env.guestMaxSessionsPerHour,
            maxSessionSeconds: auth.env.guestMaxSessionSeconds,
          },
        });
        return;
      }

      if (urlPath === '/api/auth/me' && method === 'GET') {
        const { user } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        sendJson(res, 200, {
          id: user.id,
          email: user.email ?? null,
          emailConfirmed: Boolean(user.email_confirmed_at),
          provider: user.app_metadata?.provider ?? 'email',
        });
        return;
      }

      if (urlPath === '/api/profile' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const profileData = await auth.getProfile(userClient, user.id);
        sendJson(res, 200, { profileData });
        return;
      }

      if (urlPath === '/api/profile' && method === 'PUT') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const saved = await auth.upsertProfile(userClient, user.id, body);
        sendJson(res, 200, { profileData: saved });
        return;
      }

      if (urlPath === '/api/sessions' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const sessions = await auth.listSessions(userClient, user.id);
        sendJson(res, 200, { sessions });
        return;
      }

      if (urlPath === '/api/sessions' && method === 'POST') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const result = await auth.saveSession(userClient, user.id, body);
        sendJson(res, 200, result);
        return;
      }

      if (urlPath === '/api/sessions' && method === 'DELETE') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const result = await auth.deleteAllSessions(userClient, user.id);
        sendJson(res, 200, result);
        return;
      }

      if (urlPath.startsWith('/api/sessions/') && method === 'DELETE') {
        const sessionId = decodeURIComponent(urlPath.slice('/api/sessions/'.length));
        if (!sessionId) {
          throw new AuthError(400, 'INVALID_SESSION_ID', 'Session ID is required.');
        }
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const result = await auth.deleteSession(userClient, user.id, sessionId);
        sendJson(res, 200, result);
        return;
      }

      if (urlPath === '/api/account' && method === 'DELETE') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const result = await auth.deleteAccount(userClient, user.id);
        sendJson(res, 200, result);
        return;
      }

      if (urlPath === '/api/analyze-session' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';

        let userCtx = null;
        let scopeKey = `guest:${clientIp}`;
        if (bearer) {
          userCtx = await auth.verifyToken(bearer);
          scopeKey = `user:${userCtx.user.id}`;
          const rate = userAnalysisLimiter.checkAndConsume(userCtx.user.id);
          if (!rate.allowed) {
            throw new AuthError(
              429,
              'RATE_LIMITED',
              `Analysis rate limit reached. Try again in ${rate.retryAfterSeconds}s.`
            );
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(
              429,
              'GUEST_RATE_LIMITED',
              `Guest analysis limit reached. Sign in or try again in ${Math.ceil(rate.retryAfterSeconds / 60)} min.`
            );
          }
        }

        const feedback = await analyzer.analyzeSession({
          ...body,
          scopeKey,
          learnerIdPresent: Boolean(userCtx),
        });

        let feedbackPersisted = false;
        if (
          userCtx &&
          typeof body?.sessionId === 'string' &&
          feedback.analysisStatus === 'completed' &&
          body?.consent?.feedbackConsent !== false &&
          body?.consent?.transcriptConsent !== false &&
          typeof auth.updateSessionFeedback === 'function'
        ) {
          const saveRes = await auth.updateSessionFeedback(
            userCtx.userClient,
            userCtx.user.id,
            body.sessionId,
            feedback
          );
          feedbackPersisted = Boolean(saveRes?.feedbackPersisted);
        }

        sendJson(res, 200, { feedback, feedbackPersisted });
        return;
      }

      if (urlPath === '/api/learning/exercises/generate' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Guest practice generation limit reached. Try again shortly.');
          }
        }
        const generated = await practiceService.generatePersonalizedExercises(body || {});
        sendJson(res, 200, generated);
        return;
      }

      if (urlPath === '/api/learning/exercises/evaluate' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Guest evaluation limit reached. Try again shortly.');
          }
        }
        const evaluation = await practiceService.evaluateWrittenResponse(body || {});
        sendJson(res, 200, evaluation);
        return;
      }

      if (urlPath === '/api/learning/state' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const resState = await auth.getLearningState(userClient, user.id);
        sendJson(res, 200, resState);
        return;
      }

      if (urlPath === '/api/learning/state' && method === 'PUT') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const saved = await auth.saveLearningState(userClient, user.id, body);
        sendJson(res, 200, saved);
        return;
      }

      if (urlPath === '/api/learning/state' && method === 'DELETE') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const urlObj = new URL(req.url || '/api/learning/state', 'http://localhost');
        const scope = urlObj.searchParams.get('scope') || 'all';
        const cleared = await auth.clearLearningState(userClient, user.id, scope);
        sendJson(res, 200, cleared);
        return;
      }

      if (urlPath === '/api/practice/bridge-translate' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Guest bridge limit reached. Sign in or try again shortly.');
          }
        }
        const translation = await bridgeAndPronunciationService.translateThought(body || {});
        sendJson(res, 200, translation);
        return;
      }

      if (urlPath === '/api/practice/bridge-evaluate' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Guest speaking evaluation limit reached. Try again shortly.');
          }
        }
        const evaluation = await bridgeAndPronunciationService.evaluateBilingualSpeakingAttempt(body || {});
        sendJson(res, 200, evaluation);
        return;
      }

      if (urlPath === '/api/practice/transcribe-audio' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req, 2 * 1024 * 1024);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Guest audio practice limit reached. Try again shortly.');
          }
        }
        const transcription = await bridgeAndPronunciationService.transcribeAudioAttempt(body || {});
        sendJson(res, 200, transcription);
        return;
      }

      if (urlPath === '/api/practice/state' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const resState = await auth.getPracticeState(userClient, user.id);
        sendJson(res, 200, resState);
        return;
      }

      if (urlPath === '/api/practice/state' && method === 'PUT') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const saved = await auth.savePracticeState(userClient, user.id, body);
        sendJson(res, 200, saved);
        return;
      }

      if (urlPath === '/api/practice/state' && method === 'DELETE') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const urlObj = new URL(req.url || '/api/practice/state', 'http://localhost');
        const scope = urlObj.searchParams.get('scope') || 'all';
        const cleared = await auth.clearPracticeState(userClient, user.id, scope);
        sendJson(res, 200, cleared);
        return;
      }

      if (urlPath === '/api/roleplay/custom-scenario' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Guest scenario limit reached. Sign in or try again shortly.');
          }
        }
        const generated = await customRoleplayService.generateCustomScenario(body || {});
        sendJson(res, 200, generated);
        return;
      }

      if (urlPath === '/api/adaptive/state' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const resState = await auth.getAdaptiveRoleplayState(userClient, user.id);
        sendJson(res, 200, resState);
        return;
      }

      if (urlPath === '/api/adaptive/state' && method === 'PUT') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const saved = await auth.saveAdaptiveRoleplayState(userClient, user.id, body);
        sendJson(res, 200, saved);
        return;
      }

      if (urlPath === '/api/adaptive/state' && method === 'DELETE') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const urlObj = new URL(req.url || '/api/adaptive/state', 'http://localhost');
        const scope = urlObj.searchParams.get('scope') || 'all';
        const cleared = await auth.clearAdaptiveRoleplayState(userClient, user.id, scope);
        sendJson(res, 200, cleared);
        return;
      }

      if (urlPath === '/api/analytics/summary' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const urlObj = new URL(req.url || '/api/analytics/summary', 'http://localhost');
        const preset = urlObj.searchParams.get('preset') || 'all';
        const customStart = urlObj.searchParams.get('start') || undefined;
        const customEnd = urlObj.searchParams.get('end') || undefined;
        const result = await auth.getUnifiedAnalyticsSummary(userClient, user.id, {
          preset,
          customStart,
          customEnd,
        });
        sendJson(res, 200, result);
        return;
      }

      if (urlPath === '/api/research/me' && method === 'GET') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const resState = await auth.getResearchParticipantState(userClient, user.id);
        sendJson(res, 200, {
          ...resState,
          isResearcher: isResearcherAuthorized(user),
        });
        return;
      }

      if (urlPath === '/api/research/participant' && method === 'PUT') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const saved = await auth.saveResearchParticipantState(userClient, user.id, body?.participant);
        sendJson(res, 200, saved);
        return;
      }

      if (urlPath === '/api/research/withdraw' && method === 'POST') {
        const { user, userClient } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const resW = await auth.withdrawResearchParticipant(userClient, user.id, body?.participantCode);
        sendJson(res, 200, resW);
        return;
      }

      if (urlPath === '/api/research/assess' && method === 'POST') {
        const bearer = extractBearerToken(req.headers.authorization);
        const body = await readJsonBody(req);
        const clientIp =
          req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
          req.socket.remoteAddress ||
          'local';
        if (bearer) {
          const { user } = await auth.verifyToken(bearer);
          const rate = userAnalysisLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(429, 'RATE_LIMITED', `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.`);
          }
        } else {
          const rate = guestAnalysisLimiter.checkAndConsume(clientIp);
          if (!rate.allowed) {
            throw new AuthError(429, 'GUEST_RATE_LIMITED', 'Assessment rate limit reached. Try again shortly.');
          }
        }
        const evalRes = await researchAssessmentService.evaluateSpeakingAssessment(body || {});
        sendJson(res, 200, evalRes);
        return;
      }

      if (urlPath === '/api/research/config' && method === 'PUT') {
        const { user } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const saved = await auth.saveResearchStudyConfig(user, body?.config);
        sendJson(res, 200, saved);
        return;
      }

      if (urlPath === '/api/research/dashboard' && method === 'GET') {
        const { user } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const dashboardData = await auth.listAllResearchParticipantsForResearcher(user);
        sendJson(res, 200, dashboardData);
        return;
      }

      if (urlPath === '/api/research/manual-review' && method === 'POST') {
        const { user } = await auth.verifyToken(extractBearerToken(req.headers.authorization));
        const body = await readJsonBody(req);
        const updated = await auth.updateResearchManualReview(user, body || {});
        sendJson(res, 200, updated);
        return;
      }

      if (urlPath.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Unknown API endpoint.' });
        return;
      }
    } catch (err) {
      if (err instanceof AuthError) {
        sendJson(res, err.status, { code: err.code, error: err.message });
        return;
      }
      sendJson(res, 500, { code: 'SERVER_ERROR', error: sanitizeErrorMessage(err) });
      return;
    }

    if (await tryServeStatic(urlPath, res)) {
      return;
    }

    if (await tryServeStatic('/index.html', res)) {
      return;
    }

    sendJson(res, 404, { error: 'Not found. In development, open the Vite dev server URL.' });
  });

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
    perMessageDeflate: false,
  });

  if (env.hasApiKey) {
    warmLiveModelCache({
      apiKey: env.apiKey,
      apiVersion: env.apiVersion,
      configuredModel: env.configuredModel,
    });
  }

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = (request.url || '').split('?')[0];
    if (reqUrl !== '/ws/live') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    if (!isOriginPermitted(request, allowedOrigins)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    if (activeBridges.size >= MAX_CONCURRENT_SESSIONS) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws, request) => {
    const clientIp =
      request.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
      request.socket.remoteAddress ||
      'local';

    const bridge = new LiveSessionBridge({
      ws,
      apiKey: env.apiKey,
      apiVersion: env.apiVersion,
      configuredModel: env.configuredModel,
      sdkVersion,
      authorizeSession: async ({ authToken, mode }) => {
        if (mode === 'authenticated') {
          const { user } = await auth.verifyToken(authToken);
          const rate = userLimiter.checkAndConsume(user.id);
          if (!rate.allowed) {
            throw new AuthError(
              429,
              'RATE_LIMITED',
              `Session rate limit reached. Please wait ${rate.retryAfterSeconds}s before starting another call.`
            );
          }
          return { mode: 'authenticated', userId: user.id, maxDurationMs: 0 };
        }

        const rate = guestLimiter.checkAndConsume(clientIp);
        if (!rate.allowed) {
          throw new AuthError(
            429,
            'GUEST_RATE_LIMITED',
            `Guest usage limit reached (${auth.env.guestMaxSessionsPerHour} sessions/hour). Sign in or try again in ${Math.ceil(rate.retryAfterSeconds / 60)} min.`
          );
        }
        return {
          mode: 'guest',
          maxDurationMs: auth.env.guestMaxSessionSeconds * 1000,
        };
      },
    });
    activeBridges.add(bridge);

    ws.on('message', (data) => {
      bridge.handleClientMessage(data);
    });

    ws.on('close', () => {
      activeBridges.delete(bridge);
      bridge.close('ws_closed');
    });

    ws.on('error', () => {
      activeBridges.delete(bridge);
      bridge.close('ws_error');
    });
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        actualPort = addr.port;
      }
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(listenPort, listenHost);
  });

  const closeAll = async () => {
    for (const bridge of activeBridges) {
      bridge.close('server_shutdown');
    }
    activeBridges.clear();
    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  };

  return { server, wss, port: actualPort, host: listenHost, closeAll };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  createAppServer()
    .then(({ host, port, closeAll }) => {
      const authStatus = createSupabaseAuthHelper().env;
      console.log(
        `[ENE 2.0] Backend server listening on http://${host}:${port} (WS: ws://${host}:${port}/ws/live)`
      );
      console.log(
        authStatus.authConfigured
          ? `[ENE 2.0] Supabase Auth: Configured (admin=${authStatus.adminConfigured}, googleOAuth=${authStatus.googleOAuthConfigured})`
          : '[ENE 2.0] Supabase Auth: Not configured (Guest Mode active; configure Supabase vars in .env for user accounts)'
      );
      const shutdown = () => {
        void closeAll().finally(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      if (err && err.code === 'EADDRINUSE') {
        const env = loadEnvironment();
        console.error(`[ENE 2.0] Port ${env.port} is already in use.`);
        console.error(`On Windows, find and stop the conflicting process or set PORT in .env:`);
        console.error(`  netstat -ano | findstr :${env.port}`);
      } else {
        console.error(`[ENE 2.0] Backend failed to start: ${sanitizeErrorMessage(err)}`);
      }
      process.exit(1);
    });
}
