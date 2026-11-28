import { createClient } from '@supabase/supabase-js';
import { sanitizeLearnerProfile, sanitizeObservations } from '../../shared/personalization.mjs';

export class AuthError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function loadSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const googleOAuthConfigured =
    String(process.env.VITE_SUPABASE_GOOGLE_OAUTH_ENABLED || '').toLowerCase() === 'true';

  const guestMaxSessionsPerHour =
    Number.parseInt(process.env.GUEST_MAX_SESSIONS_PER_HOUR || '5', 10) || 5;
  const guestMaxSessionSeconds =
    Number.parseInt(process.env.GUEST_MAX_SESSION_SECONDS || '600', 10) || 600;

  return {
    url,
    anonKey,
    serviceRoleKey,
    authConfigured: url.length > 0 && anonKey.length > 0,
    adminConfigured: url.length > 0 && serviceRoleKey.length > 0,
    googleOAuthConfigured: url.length > 0 && anonKey.length > 0 && googleOAuthConfigured,
    guestMaxSessionsPerHour,
    guestMaxSessionSeconds,
  };
}

export function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function createSupabaseAuthHelper(deps = {}) {
  const env = deps.env ?? loadSupabaseEnv();
  const clientFactory = deps.createClient ?? createClient;

  const anonClient = env.authConfigured
    ? clientFactory(env.url, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const adminClient = env.adminConfigured
    ? clientFactory(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const createUserClient = (accessToken) => {
    if (!env.authConfigured) {
      throw new AuthError(
        503,
        'AUTH_NOT_CONFIGURED',
        'Supabase authentication is not configured on the backend.'
      );
    }
    return clientFactory(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });
  };

  const verifyToken = async (token) => {
    if (!env.authConfigured || !anonClient) {
      throw new AuthError(
        503,
        'AUTH_NOT_CONFIGURED',
        'Supabase authentication is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in .env.'
      );
    }
    if (!token) {
      throw new AuthError(401, 'AUTH_REQUIRED', 'Missing authentication bearer token.');
    }
    const { data, error } = await anonClient.auth.getUser(token);
    if (error || !data?.user) {
      throw new AuthError(401, 'INVALID_TOKEN', 'Your session is invalid or has expired. Please sign in again.');
    }
    return {
      user: data.user,
      token,
      userClient: createUserClient(token),
    };
  };

  const getProfile = async (userClient, userId) => {
    const { data, error } = await userClient
      .from('learner_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw new AuthError(500, 'PROFILE_READ_ERROR', error.message);
    }
    if (!data) {
      return null;
    }
    return {
      profile: sanitizeLearnerProfile({
        learnerName: data.preferred_name,
        nativeLanguage: data.native_language,
        englishLevel: data.english_level,
        confidenceLevel: data.confidence_level,
        learningGoal: data.learning_goal,
        interests: data.interests,
        tutorId: data.preferred_tutor_id,
        correctionMode: data.correction_mode,
      }),
      onboardingCompleted: Boolean(data.onboarding_completed),
      transcriptConsent: data.transcript_consent !== false,
      observations: sanitizeObservations(data.observations),
      updatedAt: data.updated_at,
    };
  };

  const upsertProfile = async (userClient, userId, payload) => {
    const cleanProfile = sanitizeLearnerProfile(payload?.profile);
    const observations = sanitizeObservations(payload?.observations);
    const row = {
      user_id: userId,
      preferred_name: cleanProfile.learnerName,
      native_language: cleanProfile.nativeLanguage,
      english_level: cleanProfile.englishLevel,
      confidence_level: cleanProfile.confidenceLevel,
      learning_goal: cleanProfile.learningGoal,
      interests: cleanProfile.interests,
      preferred_tutor_id: cleanProfile.tutorId,
      correction_mode: cleanProfile.correctionMode,
      onboarding_completed: Boolean(payload?.onboardingCompleted),
      transcript_consent: payload?.transcriptConsent !== false,
      observations,
      updated_at: new Date().toISOString(),
    };

    const { error } = await userClient
      .from('learner_profiles')
      .upsert(row, { onConflict: 'user_id' });

    if (error) {
      throw new AuthError(500, 'PROFILE_WRITE_ERROR', error.message);
    }
    return {
      profile: cleanProfile,
      onboardingCompleted: row.onboarding_completed,
      transcriptConsent: row.transcript_consent,
      observations,
      updatedAt: row.updated_at,
    };
  };

  const listSessions = async (userClient, userId) => {
    const { data: sessions, error } = await userClient
      .from('conversation_sessions')
      .select('*, conversation_transcripts(*)')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(25);

    if (error) {
      throw new AuthError(500, 'SESSION_READ_ERROR', error.message);
    }

    return (sessions || []).map((s) => ({
      id: s.id,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      durationSeconds: s.duration_seconds,
      tutorId: s.tutor_id,
      tutorName: s.tutor_name,
      status: s.status,
      analytics: s.analytics_summary ?? null,
      analyticsCloudSynced: Boolean(s.analytics_summary),
      feedback: s.feedback_summary ?? null,
      feedbackCloudSynced: Boolean(s.feedback_summary),
      transcripts: Array.isArray(s.conversation_transcripts)
        ? s.conversation_transcripts
            .slice()
            .sort((a, b) => a.turn_id - b.turn_id)
            .map((t) => ({
              id: t.id,
              turnId: t.turn_id,
              role: t.role,
              text: t.content,
              finalized: true,
              interrupted: Boolean(t.interrupted),
              timestamp: Date.parse(t.spoken_at) || Date.now(),
            }))
        : [],
    }));
  };

  const saveSession = async (userClient, userId, sessionPayload) => {
    if (!sessionPayload || typeof sessionPayload.id !== 'string') {
      throw new AuthError(400, 'INVALID_SESSION', 'Session ID is required.');
    }

    const wantAnalytics =
      sessionPayload.saveAnalytics === true &&
      sessionPayload.analytics &&
      typeof sessionPayload.analytics === 'object';

    const wantFeedback =
      sessionPayload.saveFeedback === true &&
      sessionPayload.saveTranscripts !== false &&
      sessionPayload.feedback &&
      typeof sessionPayload.feedback === 'object';

    const row = {
      id: sessionPayload.id,
      user_id: userId,
      tutor_id: String(sessionPayload.tutorId || 'maya').slice(0, 32),
      tutor_name: String(sessionPayload.tutorName || 'Maya').slice(0, 60),
      started_at: sessionPayload.startedAt,
      ended_at: sessionPayload.endedAt,
      duration_seconds: Math.max(0, Math.round(Number(sessionPayload.durationSeconds) || 0)),
      status: sessionPayload.status === 'error' ? 'error' : 'completed',
      session_observation:
        typeof sessionPayload.observation === 'string'
          ? sessionPayload.observation.slice(0, 200)
          : null,
      ...(wantAnalytics ? { analytics_summary: sessionPayload.analytics } : {}),
      ...(wantFeedback ? { feedback_summary: sessionPayload.feedback } : {}),
    };

    let analyticsPersisted = wantAnalytics;
    let feedbackPersisted = wantFeedback;
    let { error: sessErr } = await userClient
      .from('conversation_sessions')
      .upsert(row, { onConflict: 'id' });

    if (
      sessErr &&
      (wantAnalytics || wantFeedback) &&
      (sessErr.code === 'PGRST204' ||
        sessErr.code === '42703' ||
        String(sessErr.message || '').includes('analytics_summary') ||
        String(sessErr.message || '').includes('feedback_summary'))
    ) {
      // Fallback safely if 0003/0004 migrations are pending without pretending cloud save succeeded
      const { analytics_summary: _a, feedback_summary: _f, ...fallbackRow } = row;
      const retry = await userClient
        .from('conversation_sessions')
        .upsert(fallbackRow, { onConflict: 'id' });
      sessErr = retry.error;
      analyticsPersisted = false;
      feedbackPersisted = false;
    }

    if (sessErr) {
      throw new AuthError(500, 'SESSION_WRITE_ERROR', sessErr.message);
    }

    if (sessionPayload.saveTranscripts === true && Array.isArray(sessionPayload.transcripts)) {
      const transcriptRows = sessionPayload.transcripts
        .filter((t) => t && (t.role === 'user' || t.role === 'tutor') && typeof t.text === 'string' && t.text.trim())
        .slice(0, 200)
        .map((t, idx) => ({
          session_id: row.id,
          user_id: userId,
          turn_id: Number.isFinite(Number(t.turnId)) ? Number(t.turnId) : idx + 1,
          role: t.role,
          content: t.text.slice(0, 4000),
          interrupted: Boolean(t.interrupted),
          spoken_at: new Date(Number(t.timestamp) || Date.now()).toISOString(),
        }));

      if (transcriptRows.length > 0) {
        const { error: transErr } = await userClient
          .from('conversation_transcripts')
          .insert(transcriptRows);
        if (transErr) {
          throw new AuthError(500, 'TRANSCRIPT_WRITE_ERROR', transErr.message);
        }
      }
    }

    return { saved: true, id: row.id, analyticsPersisted, feedbackPersisted };
  };

  const deleteSession = async (userClient, userId, sessionId) => {
    const { error } = await userClient
      .from('conversation_sessions')
      .delete()
      .eq('id', sessionId)
      .eq('user_id', userId);
    if (error) {
      throw new AuthError(500, 'SESSION_DELETE_ERROR', error.message);
    }
    return { deleted: true };
  };

  const deleteAllSessions = async (userClient, userId) => {
    const { error } = await userClient
      .from('conversation_sessions')
      .delete()
      .eq('user_id', userId);
    if (error) {
      throw new AuthError(500, 'SESSION_DELETE_ERROR', error.message);
    }
    return { deleted: true };
  };

  const deleteAccount = async (userClient, userId) => {
    // Delete all user-owned database records first via RLS-enforced client.
    await userClient.from('conversation_transcripts').delete().eq('user_id', userId);
    await userClient.from('conversation_sessions').delete().eq('user_id', userId);
    await userClient.from('learning_goals').delete().eq('user_id', userId);
    await userClient.from('vocabulary_records').delete().eq('user_id', userId);
    await userClient.from('grammar_mistake_records').delete().eq('user_id', userId);
    await userClient.from('session_feedback').delete().eq('user_id', userId);
    await userClient.from('learning_progress').delete().eq('user_id', userId);
    await userClient.from('learner_profiles').delete().eq('user_id', userId);

    if (!adminClient) {
      return {
        dataDeleted: true,
        authUserDeleted: false,
        message:
          'Personal data removed from PostgreSQL. Configure SUPABASE_SERVICE_ROLE_KEY on the backend to also remove the Auth user record automatically.',
      };
    }

    const { error } = await adminClient.auth.admin.deleteUser(userId);
    if (error) {
      throw new AuthError(500, 'ACCOUNT_DELETE_ERROR', error.message);
    }
    return {
      dataDeleted: true,
      authUserDeleted: true,
      message: 'Account and all associated personal data deleted permanently.',
    };
  };

  const updateSessionFeedback = async (userClient, userId, sessionId, feedback) => {
    if (!sessionId || !feedback || typeof feedback !== 'object') {
      return { feedbackPersisted: false };
    }
    const { error } = await userClient
      .from('conversation_sessions')
      .update({ feedback_summary: feedback })
      .eq('id', sessionId)
      .eq('user_id', userId);

    if (error) {
      if (
        error.code === 'PGRST204' ||
        error.code === '42703' ||
        String(error.message || '').includes('feedback_summary')
      ) {
        return { feedbackPersisted: false };
      }
      return { feedbackPersisted: false };
    }
    return { feedbackPersisted: true };
  };

  return {
    env,
    verifyToken,
    getProfile,
    upsertProfile,
    listSessions,
    saveSession,
    updateSessionFeedback,
    deleteSession,
    deleteAllSessions,
    deleteAccount,
  };
}
