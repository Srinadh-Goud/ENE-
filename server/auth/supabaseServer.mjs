import { createClient } from '@supabase/supabase-js';
import { aggregateLearnerProgress } from '../../shared/learnerAnalytics.mjs';
import {
  DEFAULT_STUDY_CONFIG,
  assignBalancedConditionOrder,
  generateStudyParticipantCode,
} from '../../shared/haiResearch.mjs';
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

export function isResearcherAuthorized(user, researcherEmailsEnv = process.env.RESEARCHER_EMAILS || '') {
  if (!user) return false;
  if (user.app_metadata?.role === 'researcher') return true;
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (!email) return false;
  const allowlist = researcherEmailsEnv
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(email);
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
        bilingualMode: data.bilingual_mode,
      }),
      onboardingCompleted: Boolean(data.onboarding_completed),
      transcriptConsent: data.transcript_consent !== false,
      studyConsent: Boolean(data.study_consent),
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
      bilingual_mode: cleanProfile.bilingualMode,
      onboarding_completed: Boolean(payload?.onboardingCompleted),
      transcript_consent: payload?.transcriptConsent !== false,
      study_consent: Boolean(payload?.studyConsent),
      observations,
      updated_at: new Date().toISOString(),
    };

    let { error } = await userClient
      .from('learner_profiles')
      .upsert(row, { onConflict: 'user_id' });

    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        String(error.message || '').includes('bilingual_mode') ||
        String(error.message || '').includes('study_consent'))
    ) {
      const legacyRow = { ...row };
      delete legacyRow.bilingual_mode;
      delete legacyRow.study_consent;
      ({ error } = await userClient
        .from('learner_profiles')
        .upsert(legacyRow, { onConflict: 'user_id' }));
    }

    if (error) {
      throw new AuthError(500, 'PROFILE_WRITE_ERROR', error.message);
    }
    return {
      profile: cleanProfile,
      onboardingCompleted: row.onboarding_completed,
      transcriptConsent: row.transcript_consent,
      studyConsent: row.study_consent,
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
    await userClient.from('grammar_exercise_attempts').delete().eq('user_id', userId);
    await userClient.from('research_assessments').delete().eq('user_id', userId);
    await userClient.from('research_participants').delete().eq('user_id', userId);
    await userClient.from('custom_roleplay_scenarios').delete().eq('user_id', userId);
    await userClient.from('roleplay_sessions').delete().eq('user_id', userId);
    await userClient.from('learner_adaptive_state').delete().eq('user_id', userId);
    await userClient.from('bridge_practice_records').delete().eq('user_id', userId);
    await userClient.from('pronunciation_practice_attempts').delete().eq('user_id', userId);
    await userClient.from('learner_practice_state').delete().eq('user_id', userId);
    await userClient.from('learner_learning_state').delete().eq('user_id', userId);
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

  const getLearningState = async (userClient, userId) => {
    try {
      const [stateRes, vocabRes, mistakeRes, attemptsRes] = await Promise.all([
        userClient.from('learner_learning_state').select('*').eq('user_id', userId).maybeSingle(),
        userClient.from('vocabulary_records').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(200),
        userClient.from('grammar_mistake_records').select('*').eq('user_id', userId).order('last_observed_at', { ascending: false }).limit(50),
        userClient.from('grammar_exercise_attempts').select('*').eq('user_id', userId).order('attempted_at', { ascending: false }).limit(60),
      ]);

      if (stateRes.error || vocabRes.error || mistakeRes.error || attemptsRes.error) {
        return { cloudReady: false, state: null };
      }

      const vocabulary = (vocabRes.data || []).map((v) => ({
        id: v.meaning_key ? `vocab-${v.meaning_key}` : String(v.id),
        wordOrExpression: v.word_or_phrase,
        meaningKey: v.meaning_key || String(v.word_or_phrase || '').toLowerCase(),
        simpleMeaning: v.meaning,
        partOfSpeech: v.part_of_speech || 'expression',
        naturalExample: v.natural_example || '',
        nativeLanguageMeaning: v.native_meaning || null,
        usageExplanation: v.conversation_context || 'Everyday communication',
        category: v.category || 'everyday',
        sourceType: v.source_type || 'manual',
        sourceSessionId: v.session_id || null,
        proficiencyFit: v.proficiency_fit || 'Intermediate',
        dateAdded: v.created_at,
        learningStatus: v.learning_status || 'new',
        easeFactor: Number.isFinite(Number(v.ease_factor)) ? Number(v.ease_factor) : 2.5,
        intervalDays: Number.isFinite(Number(v.interval_days)) ? Number(v.interval_days) : 0,
        repetitions: Number.isFinite(Number(v.repetitions)) ? Number(v.repetitions) : 0,
        lastReviewedAt: v.last_reviewed_at || null,
        nextReviewAt: v.next_review_at || v.created_at,
        revisionHistory: Array.isArray(v.revision_history) ? v.revision_history : [],
      }));

      const mistakes = (mistakeRes.data || []).map((m) => ({
        id: m.concept_key ? `mistake-${m.concept_key}` : String(m.id),
        conceptKey: m.concept_key || `${m.category}::core`,
        category: m.category || 'other',
        topicId: m.topic_id || m.category || 'verb_tense',
        grammarConcept: m.grammar_concept || m.category || 'Grammar concept',
        occurrenceCount: Number(m.frequency) || 1,
        firstObservedAt: m.first_observed_at || m.created_at,
        lastObservedAt: m.last_observed_at || m.updated_at,
        sourceSessionIds: Array.isArray(m.source_session_ids) ? m.source_session_ids : [],
        examples: Array.isArray(m.examples) ? m.examples : [],
        practiceAttempts: Number(m.practice_attempts) || 0,
        successfulCorrections: Number(m.successful_corrections) || 0,
        status: m.status || 'isolated',
      }));

      const exerciseAttempts = (attemptsRes.data || []).map((a) => ({
        id: a.id,
        topicId: a.topic_id,
        exerciseType: a.exercise_type,
        prompt: a.prompt,
        correct: Boolean(a.correct),
        attemptedAt: a.attempted_at,
      }));

      return {
        cloudReady: true,
        educationalMemoryConsent: stateRes.data ? stateRes.data.educational_memory_consent !== false : true,
        state: {
          version: 1,
          vocabulary,
          mistakes,
          exerciseAttempts,
          processedSessionIds: Array.isArray(stateRes.data?.processed_session_ids)
            ? stateRes.data.processed_session_ids
            : [],
          dismissedRecommendationIds: Array.isArray(stateRes.data?.dismissed_recommendation_ids)
            ? stateRes.data.dismissed_recommendation_ids
            : [],
          updatedAt: stateRes.data?.updated_at || new Date().toISOString(),
        },
      };
    } catch {
      return { cloudReady: false, state: null };
    }
  };

  const syncKeyedRows = async (userClient, table, userId, keyColumn, rawRows) => {
    const dedupedMap = new Map();
    for (const r of rawRows) {
      const k = r[keyColumn];
      if (k && !dedupedMap.has(k)) {
        dedupedMap.set(k, r);
      }
    }
    const rows = Array.from(dedupedMap.values());
    if (rows.length === 0) {
      const delAll = await userClient.from(table).delete().eq('user_id', userId);
      return { error: delAll.error || null };
    }

    const existingRes = await userClient.from(table).select(`id,${keyColumn}`).eq('user_id', userId);
    if (existingRes.error) {
      return { error: existingRes.error };
    }

    const existingByKey = new Map();
    const toDeleteIds = [];
    for (const existingRow of existingRes.data || []) {
      const existingKey = existingRow[keyColumn];
      if (!existingKey || !dedupedMap.has(existingKey)) {
        toDeleteIds.push(existingRow.id);
      } else if (!existingByKey.has(existingKey)) {
        existingByKey.set(existingKey, existingRow.id);
      } else {
        toDeleteIds.push(existingRow.id);
      }
    }

    if (toDeleteIds.length > 0) {
      const delRemoved = await userClient.from(table).delete().eq('user_id', userId).in('id', toDeleteIds);
      if (delRemoved.error) {
        return { error: delRemoved.error };
      }
    }

    const toInsert = [];
    for (const row of rows) {
      const existingId = existingByKey.get(row[keyColumn]);
      if (existingId) {
        const upd = await userClient.from(table).update(row).eq('user_id', userId).eq('id', existingId);
        if (upd.error) {
          return { error: upd.error };
        }
      } else {
        toInsert.push(row);
      }
    }

    if (toInsert.length > 0) {
      const ins = await userClient.from(table).insert(toInsert);
      if (ins.error) {
        return { error: ins.error };
      }
    }
    return { error: null };
  };

  const saveLearningState = async (userClient, userId, payload) => {
    try {
      const state = payload?.state || {};
      const consent = payload?.educationalMemoryConsent !== false;
      const metaRes = await userClient.from('learner_learning_state').upsert(
        {
          user_id: userId,
          educational_memory_consent: consent,
          processed_session_ids: Array.isArray(state.processedSessionIds)
            ? state.processedSessionIds.slice(-100)
            : [],
          dismissed_recommendation_ids: Array.isArray(state.dismissedRecommendationIds)
            ? state.dismissedRecommendationIds.slice(-50)
            : [],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (metaRes.error) {
        return { cloudSynced: false, error: metaRes.error.message };
      }

      if (!consent) {
        return { cloudSynced: true };
      }

      const vocabRows = (Array.isArray(state.vocabulary) ? state.vocabulary : []).slice(0, 200).map((v) => ({
        user_id: userId,
        meaning_key: String(v.meaningKey || v.wordOrExpression).slice(0, 160),
        session_id: v.sourceSessionId || null,
        word_or_phrase: String(v.wordOrExpression || '').slice(0, 140),
        meaning: String(v.simpleMeaning || '').slice(0, 300),
        conversation_context: String(v.usageExplanation || '').slice(0, 260),
        natural_example: String(v.naturalExample || '').slice(0, 300),
        part_of_speech: String(v.partOfSpeech || 'expression').slice(0, 40),
        native_meaning: v.nativeLanguageMeaning ? String(v.nativeLanguageMeaning).slice(0, 300) : null,
        category: String(v.category || 'everyday').slice(0, 40),
        source_type: String(v.sourceType || 'manual').slice(0, 30),
        proficiency_fit: String(v.proficiencyFit || 'Intermediate').slice(0, 30),
        learning_status: ['new', 'practicing', 'mastered'].includes(v.learningStatus)
          ? v.learningStatus
          : v.learningStatus === 'practiced'
            ? 'mastered'
            : v.learningStatus === 'learning' || v.learningStatus === 'due'
              ? 'practicing'
              : 'new',
        ease_factor: Number.isFinite(Number(v.easeFactor)) ? Number(v.easeFactor) : 2.5,
        interval_days: Math.max(0, Math.round(Number(v.intervalDays) || 0)),
        repetitions: Math.max(0, Math.round(Number(v.repetitions) || 0)),
        last_reviewed_at: v.lastReviewedAt || null,
        next_review_at: v.nextReviewAt || new Date().toISOString(),
        revision_history: Array.isArray(v.revisionHistory) ? v.revisionHistory.slice(-20) : [],
        updated_at: new Date().toISOString(),
      }));

      const vSync = await syncKeyedRows(userClient, 'vocabulary_records', userId, 'meaning_key', vocabRows);
      if (vSync.error) {
        return { cloudSynced: false, error: vSync.error.message };
      }

      const mistakeRows = (Array.isArray(state.mistakes) ? state.mistakes : []).slice(0, 50).map((m) => ({
        user_id: userId,
        concept_key: String(m.conceptKey || `${m.category}::core`).slice(0, 120),
        topic_id: String(m.topicId || m.category || 'verb_tense').slice(0, 60),
        grammar_concept: String(m.grammarConcept || '').slice(0, 120),
        original_utterance: String(m.examples?.[0]?.originalSentence || m.grammarConcept || '').slice(0, 300),
        corrected_expression: String(m.examples?.[0]?.correctedSentence || '').slice(0, 300),
        explanation: String(m.examples?.[0]?.explanationEnglish || m.grammarConcept || '').slice(0, 400),
        category: String(m.category || 'other').slice(0, 60),
        frequency: Math.max(1, Math.round(Number(m.occurrenceCount) || 1)),
        resolved: m.status === 'stabilized',
        first_observed_at: m.firstObservedAt || new Date().toISOString(),
        last_observed_at: m.lastObservedAt || new Date().toISOString(),
        source_session_ids: Array.isArray(m.sourceSessionIds) ? m.sourceSessionIds.slice(-20) : [],
        examples: Array.isArray(m.examples) ? m.examples.slice(0, 5) : [],
        practice_attempts: Math.max(0, Math.round(Number(m.practiceAttempts) || 0)),
        successful_corrections: Math.max(0, Math.round(Number(m.successfulCorrections) || 0)),
        status: String(m.status || 'isolated').slice(0, 30),
        updated_at: new Date().toISOString(),
      }));

      const mSync = await syncKeyedRows(userClient, 'grammar_mistake_records', userId, 'concept_key', mistakeRows);
      if (mSync.error) {
        return { cloudSynced: false, error: mSync.error.message };
      }

      const attemptRows = (Array.isArray(state.exerciseAttempts) ? state.exerciseAttempts : [])
        .slice(0, 60)
        .map((a) => ({
          id: String(a.id).slice(0, 80),
          user_id: userId,
          topic_id: String(a.topicId || 'verb_tense').slice(0, 60),
          exercise_type: String(a.exerciseType || 'practice').slice(0, 40),
          prompt: String(a.prompt || '').slice(0, 260),
          correct: Boolean(a.correct),
          attempted_at: a.attemptedAt || new Date().toISOString(),
        }));
      if (attemptRows.length > 0) {
        const aUpsert = await userClient.from('grammar_exercise_attempts').upsert(attemptRows, { onConflict: 'id' });
        if (aUpsert.error) {
          return { cloudSynced: false, error: aUpsert.error.message };
        }
      }

      return { cloudSynced: true };
    } catch (err) {
      return { cloudSynced: false, error: err instanceof Error ? err.message : 'Sync unavailable' };
    }
  };

  const clearLearningState = async (userClient, userId, scope = 'all') => {
    try {
      if (scope === 'vocabulary' || scope === 'all') {
        await userClient.from('vocabulary_records').delete().eq('user_id', userId);
      }
      if (scope === 'mistakes' || scope === 'all') {
        await userClient.from('grammar_mistake_records').delete().eq('user_id', userId);
        await userClient.from('grammar_exercise_attempts').delete().eq('user_id', userId);
      }
      if (scope === 'all') {
        await userClient.from('learner_learning_state').delete().eq('user_id', userId);
      }
      return { cleared: true };
    } catch {
      return { cleared: false };
    }
  };

  const getPracticeState = async (userClient, userId) => {
    try {
      const [metaRes, bridgeRes, pronRes] = await Promise.all([
        userClient.from('learner_practice_state').select('*').eq('user_id', userId).maybeSingle(),
        userClient
          .from('bridge_practice_records')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(40),
        userClient
          .from('pronunciation_practice_attempts')
          .select('*')
          .eq('user_id', userId)
          .order('attempted_at', { ascending: false })
          .limit(50),
      ]);

      if (metaRes.error || bridgeRes.error || pronRes.error) {
        return { cloudReady: false, state: null };
      }

      const bridgeHistory = (bridgeRes.data || []).map((r) => ({
        id: String(r.id),
        sourceLanguage: r.source_language || 'Telugu',
        bilingualMode: r.bilingual_mode || 'balanced_bilingual',
        inputModality: r.input_modality === 'voice' ? 'voice' : 'text',
        originalExpression: r.original_thought || null,
        naturalEnglish: r.natural_english || r.simple_english || '',
        recognizedAttempt: r.spoken_attempt ?? null,
        semanticMatch:
          typeof r.semantically_equivalent === 'boolean' ? r.semantically_equivalent : null,
        practicedAt: r.created_at,
        analyticsDurationSeconds: null,
        cloudSynced: true,
      }));

      const pronunciationHistory = (pronRes.data || []).map((p) => ({
        id: String(p.id),
        targetText: String(p.target_text || ''),
        category: String(p.category || 'practical'),
        recognizedTranscript: p.recognized_transcript || null,
        alignment: null,
        recognitionAvailable: Boolean(p.recognized_transcript),
        assessmentMethod: 'recognition_word_alignment',
        attemptDurationSeconds: Number(p.speech_metrics?.speakingDurationSeconds || 0),
        speakingDurationSeconds: p.speech_metrics?.speakingDurationSeconds ?? null,
        pitchSummary: p.speech_metrics?.pitchQuality
          ? {
              pitchMeanHz: p.speech_metrics?.pitchMeanHz ?? null,
              pitchQuality: p.speech_metrics.pitchQuality,
            }
          : null,
        analyticsSnapshot: null,
        practicedAt: p.attempted_at,
        cloudSynced: true,
      }));

      const mismatches = Array.isArray(metaRes.data?.recent_mismatch_words)
        ? metaRes.data.recent_mismatch_words
            .filter((item) => item && typeof item.word === 'string')
            .map((item) => ({
              word: String(item.word),
              count: Number(item.count || 1),
              lastSeenAt: String(item.lastSeenAt || new Date().toISOString()),
              note: String(item.note || 'Recognition word mismatch'),
            }))
        : [];

      return {
        cloudReady: true,
        state: {
          version: 1,
          bridgeHistory,
          pronunciationHistory,
          recognitionMismatches: mismatches,
          updatedAt: metaRes.data?.updated_at || new Date().toISOString(),
        },
      };
    } catch {
      return { cloudReady: false, state: null };
    }
  };

  const savePracticeState = async (userClient, userId, payload) => {
    try {
      const state = payload?.state || {};
      const consent = payload?.educationalMemoryConsent !== false;
      const bridgeList = Array.isArray(state.bridgeHistory) ? state.bridgeHistory : [];
      const pronList = Array.isArray(state.pronunciationHistory) ? state.pronunciationHistory : [];
      const mismatchList = Array.isArray(state.recognitionMismatches) ? state.recognitionMismatches : [];

      const metaRes = await userClient.from('learner_practice_state').upsert(
        {
          user_id: userId,
          bridge_saved_count: bridgeList.length,
          recent_mismatch_words: consent ? mismatchList.slice(0, 20) : [],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (metaRes.error) {
        return { cloudSynced: false, error: metaRes.error.message };
      }

      if (!consent) {
        return { cloudSynced: true };
      }

      const bridgeRows = bridgeList.slice(0, 40).map((b) => ({
        id: String(b.id).slice(0, 90),
        user_id: userId,
        source_language: String(b.sourceLanguage || 'Telugu').slice(0, 40),
        input_modality: b.inputModality === 'voice' ? 'voice' : 'text',
        original_thought: String(b.originalExpression || '').slice(0, 400),
        intended_meaning: String(b.naturalEnglish || '').slice(0, 320),
        simple_english: String(b.naturalEnglish || '').slice(0, 320),
        natural_english: String(b.naturalEnglish || '').slice(0, 320),
        professional_english: String(b.naturalEnglish || '').slice(0, 320),
        spoken_attempt: b.recognizedAttempt ? String(b.recognizedAttempt).slice(0, 320) : null,
        semantically_equivalent:
          typeof b.semanticMatch === 'boolean' ? b.semanticMatch : null,
        bilingual_mode: String(b.bilingualMode || 'balanced_bilingual').slice(0, 40),
        created_at: b.practicedAt || new Date().toISOString(),
      }));

      if (bridgeRows.length === 0) {
        await userClient.from('bridge_practice_records').delete().eq('user_id', userId);
      } else {
        const bUpsert = await userClient
          .from('bridge_practice_records')
          .upsert(bridgeRows, { onConflict: 'id' });
        if (bUpsert.error) {
          return { cloudSynced: false, error: bUpsert.error.message };
        }
      }

      const pronRows = pronList
        .slice(0, 50)
        .map((p) => ({
          id: String(p.id).slice(0, 90),
          user_id: userId,
          item_id: String(p.targetText || 'custom').slice(0, 80).toLowerCase(),
          category: String(p.category || 'practical').slice(0, 60),
          target_text: String(p.targetText || '').slice(0, 320),
          recognized_transcript: String(p.recognizedTranscript || '').slice(0, 320),
          alignment_status: String(p.alignment?.assessmentStatus || 'partial').slice(0, 40),
          mismatched_words: Array.isArray(p.alignment?.missingWords)
            ? p.alignment.missingWords.slice(0, 20)
            : [],
          speech_metrics: {
            speakingDurationSeconds: p.speakingDurationSeconds ?? null,
            pitchMeanHz: p.pitchSummary?.pitchMeanHz ?? null,
            pitchQuality: p.pitchSummary?.pitchQuality ?? null,
          },
          attempted_at: p.practicedAt || new Date().toISOString(),
        }));

      if (pronRows.length === 0) {
        await userClient.from('pronunciation_practice_attempts').delete().eq('user_id', userId);
      } else {
        const pUpsert = await userClient
          .from('pronunciation_practice_attempts')
          .upsert(pronRows, { onConflict: 'id' });
        if (pUpsert.error) {
          return { cloudSynced: false, error: pUpsert.error.message };
        }
      }

      return { cloudSynced: true };
    } catch (err) {
      return { cloudSynced: false, error: err instanceof Error ? err.message : 'Sync unavailable' };
    }
  };

  const clearPracticeState = async (userClient, userId, scope = 'all') => {
    try {
      if (scope === 'bridge' || scope === 'all') {
        await userClient.from('bridge_practice_records').delete().eq('user_id', userId);
      }
      if (scope === 'pronunciation' || scope === 'all') {
        await userClient.from('pronunciation_practice_attempts').delete().eq('user_id', userId);
      }
      if (scope === 'all') {
        await userClient.from('learner_practice_state').delete().eq('user_id', userId);
      }
      return { cleared: true };
    } catch {
      return { cleared: false };
    }
  };

  const getAdaptiveRoleplayState = async (userClient, userId) => {
    try {
      const [metaRes, customRes, sessionRes] = await Promise.all([
        userClient.from('learner_adaptive_state').select('*').eq('user_id', userId).maybeSingle(),
        userClient
          .from('custom_roleplay_scenarios')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30),
        userClient
          .from('roleplay_sessions')
          .select('*')
          .eq('user_id', userId)
          .order('completed_at', { ascending: false })
          .limit(40),
      ]);

      if (metaRes.error || customRes.error || sessionRes.error) {
        return { cloudReady: false, state: null };
      }

      const customScenarios = (customRes.data || []).map((c) => ({
        id: String(c.id),
        category: 'custom',
        isCustom: true,
        title: String(c.title || ''),
        description: String(c.description || ''),
        aiRoleTitle: String(c.ai_role_title || ''),
        defaultDifficulty: c.default_difficulty || 'Intermediate',
        suggestedDurationMinutes: Number(c.suggested_duration_minutes || 7),
        recommendedTutorId: 'maya',
        learningObjective: String(c.learning_objective || ''),
        objectives: Array.isArray(c.objectives) ? c.objectives : [],
        aiBehavioralGuidance: String(c.ai_behavioral_guidance || ''),
      }));

      const roleplaySessions = (sessionRes.data || []).map((s) => ({
        id: String(s.id),
        scenarioId: String(s.scenario_id),
        scenarioTitle: String(s.scenario_title || ''),
        category: String(s.category || 'everyday'),
        difficulty: s.difficulty || 'Intermediate',
        interactionModality: s.interaction_modality || 'voice',
        durationSeconds: Number(s.duration_seconds || 0),
        objectives: Array.isArray(s.objectives) ? s.objectives : [],
        feedbackAvailable: Boolean(s.feedback_available),
        feedback: s.feedback_summary || null,
        analytics: s.analytics_summary || null,
        completedAt: s.completed_at,
        cloudSynced: true,
      }));

      return {
        cloudReady: true,
        state: {
          version: 1,
          selectedPathwayId: metaRes.data?.selected_pathway_id || null,
          completedActivityIds: Array.isArray(metaRes.data?.completed_activity_ids)
            ? metaRes.data.completed_activity_ids
            : [],
          unfinishedActivity: metaRes.data?.unfinished_activity || null,
          difficultyOverride: metaRes.data?.difficulty_override || null,
          dismissedRecommendationIds: Array.isArray(metaRes.data?.dismissed_recommendation_ids)
            ? metaRes.data.dismissed_recommendation_ids
            : [],
          customScenarios,
          roleplaySessions,
          updatedAt: metaRes.data?.updated_at || new Date().toISOString(),
        },
      };
    } catch {
      return { cloudReady: false, state: null };
    }
  };

  const saveAdaptiveRoleplayState = async (userClient, userId, payload) => {
    try {
      const state = payload?.state || {};
      const consent = payload?.educationalMemoryConsent !== false;
      const metaRes = await userClient.from('learner_adaptive_state').upsert(
        {
          user_id: userId,
          selected_pathway_id: state.selectedPathwayId || null,
          completed_activity_ids:
            consent && Array.isArray(state.completedActivityIds)
              ? state.completedActivityIds.slice(0, 60)
              : [],
          unfinished_activity: consent ? state.unfinishedActivity || null : null,
          difficulty_override: state.difficultyOverride || null,
          dismissed_recommendation_ids: Array.isArray(state.dismissedRecommendationIds)
            ? state.dismissedRecommendationIds.slice(-40)
            : [],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (metaRes.error) {
        return { cloudSynced: false, error: metaRes.error.message };
      }

      if (!consent) {
        return { cloudSynced: true };
      }

      const customList = Array.isArray(state.customScenarios) ? state.customScenarios : [];
      if (customList.length === 0) {
        await userClient.from('custom_roleplay_scenarios').delete().eq('user_id', userId);
      } else {
        const customRows = customList.slice(0, 30).map((c) => ({
          id: String(c.id).slice(0, 90),
          user_id: userId,
          title: String(c.title || '').slice(0, 120),
          description: String(c.description || '').slice(0, 500),
          ai_role_title: String(c.aiRoleTitle || '').slice(0, 120),
          default_difficulty: String(c.defaultDifficulty || 'Intermediate').slice(0, 30),
          suggested_duration_minutes: Math.max(
            3,
            Math.min(25, Number(c.suggestedDurationMinutes) || 7)
          ),
          learning_objective: String(c.learningObjective || '').slice(0, 240),
          objectives: Array.isArray(c.objectives) ? c.objectives.slice(0, 6) : [],
          ai_behavioral_guidance: String(c.aiBehavioralGuidance || '').slice(0, 400),
        }));
        const cRes = await userClient
          .from('custom_roleplay_scenarios')
          .upsert(customRows, { onConflict: 'id' });
        if (cRes.error) {
          return { cloudSynced: false, error: cRes.error.message };
        }
      }

      const sessionList = Array.isArray(state.roleplaySessions) ? state.roleplaySessions : [];
      if (sessionList.length === 0) {
        await userClient.from('roleplay_sessions').delete().eq('user_id', userId);
      } else {
        const rpRows = sessionList.slice(0, 40).map((r) => ({
          id: String(r.id).slice(0, 90),
          user_id: userId,
          scenario_id: String(r.scenarioId || 'custom').slice(0, 90),
          scenario_title: String(r.scenarioTitle || '').slice(0, 140),
          category: String(r.category || 'everyday').slice(0, 40),
          difficulty: String(r.difficulty || 'Intermediate').slice(0, 30),
          interaction_modality: String(r.interactionModality || 'voice').slice(0, 30),
          duration_seconds: Math.max(0, Math.round(Number(r.durationSeconds) || 0)),
          objectives: Array.isArray(r.objectives) ? r.objectives.slice(0, 6) : [],
          feedback_available: Boolean(r.feedbackAvailable),
          feedback_summary: r.feedback || null,
          analytics_summary: r.analytics || null,
          completed_at: r.completedAt || new Date().toISOString(),
        }));
        const sRes = await userClient
          .from('roleplay_sessions')
          .upsert(rpRows, { onConflict: 'id' });
        if (sRes.error) {
          return { cloudSynced: false, error: sRes.error.message };
        }
      }

      return { cloudSynced: true };
    } catch (err) {
      return { cloudSynced: false, error: err instanceof Error ? err.message : 'Sync unavailable' };
    }
  };

  const clearAdaptiveRoleplayState = async (userClient, userId, scope = 'all') => {
    try {
      if (scope === 'roleplays' || scope === 'all') {
        await userClient.from('roleplay_sessions').delete().eq('user_id', userId);
      }
      if (scope === 'custom' || scope === 'all') {
        await userClient.from('custom_roleplay_scenarios').delete().eq('user_id', userId);
      }
      if (scope === 'all') {
        await userClient.from('learner_adaptive_state').delete().eq('user_id', userId);
      }
      return { cleared: true };
    } catch {
      return { cleared: false };
    }
  };

  const getUnifiedAnalyticsSummary = async (userClient, userId, dateRange = { preset: 'all' }) => {
    try {
      const [profileData, sessionsList, learningRes, practiceRes, adaptiveRes] = await Promise.all([
        getProfile(userClient, userId).catch(() => null),
        listSessions(userClient, userId).catch(() => null),
        getLearningState(userClient, userId).catch(() => ({ cloudReady: false, state: null })),
        getPracticeState(userClient, userId).catch(() => ({ cloudReady: false, state: null })),
        getAdaptiveRoleplayState(userClient, userId).catch(() => ({ cloudReady: false, state: null })),
      ]);

      if (!Array.isArray(sessionsList)) {
        return { cloudReady: false, summary: null };
      }

      const summary = aggregateLearnerProgress({
        memory: {
          profile: profileData?.profile || sanitizeLearnerProfile(null),
          sessions: sessionsList,
          studyConsent: Boolean(profileData?.studyConsent),
        },
        learningMemory: learningRes?.state || {},
        practiceMemory: practiceRes?.state || {},
        adaptiveMemory: adaptiveRes?.state || {},
        dateRange,
      });

      return { cloudReady: true, summary };
    } catch {
      return { cloudReady: false, summary: null };
    }
  };

  const mapParticipantRow = (row, assessmentsRows = []) => ({
    participantCode: String(row.participant_code),
    studyVersion: String(row.study_version || DEFAULT_STUDY_CONFIG.studyVersion),
    taskVersion: String(row.task_version || DEFAULT_STUDY_CONFIG.taskVersion),
    conditionOrder: row.condition_order === 'BA' ? 'BA' : 'AB',
    lockedAt: row.locked_at,
    interactionModality: row.interaction_modality || 'voice',
    consent: {
      consented: Boolean(row.consented),
      adultConfirmed: Boolean(row.adult_confirmed),
      institutionalApprovalConfirmed: Boolean(row.institutional_approval_confirmed),
      transcriptConsent: Boolean(row.transcript_consent),
      consentedAt: row.consented_at || row.locked_at,
    },
    conditionProgress: row.condition_progress || {
      nonAiPracticeSeconds: null,
      aiPracticeSeconds: null,
      aiFeaturesUsed: [],
      currentStep: 'pre_study',
    },
    assessments: (assessmentsRows || [])
      .filter((a) => a.participant_code === row.participant_code)
      .map((a) => ({
        id: String(a.id),
        taskId: String(a.task_id),
        condition: a.condition === 'ai' ? 'ai' : 'non_ai',
        timing: a.timing === 'post' ? 'post' : 'pre',
        modality: a.modality || 'voice',
        capturedAt: a.captured_at,
        durationSeconds: Number(a.duration_seconds || 0),
        transcript: a.transcript ?? null,
        speechMeasurements: a.speech_measurements || {},
        transcriptMeasurements: a.transcript_measurements || {},
        audioMeasurements: a.audio_measurements || {},
        availability: a.availability || 'available',
        rubric: a.rubric ?? null,
      })),
    questionnaires: {
      preStudy: row.pre_study_responses ?? undefined,
      postNonAi: row.post_non_ai_responses ?? undefined,
      postAi: row.post_ai_responses ?? undefined,
      finalComparative: row.final_comparative_responses ?? undefined,
    },
    protocolDeviations: Array.isArray(row.protocol_deviations) ? row.protocol_deviations : [],
    withdrawn: Boolean(row.withdrawn),
    withdrawnAt: row.withdrawn_at ?? null,
    completedAt: row.completed_at ?? null,
  });

  const getResearchStudyConfig = async (userClient) => {
    try {
      const { data, error } = await userClient
        .from('research_study_configs')
        .select('*')
        .eq('id', 'active')
        .maybeSingle();
      if (error || !data) {
        return { cloudReady: !error, config: { ...DEFAULT_STUDY_CONFIG } };
      }
      return {
        cloudReady: true,
        config: { ...DEFAULT_STUDY_CONFIG, ...(data.config_payload || {}) },
      };
    } catch {
      return { cloudReady: false, config: { ...DEFAULT_STUDY_CONFIG } };
    }
  };

  const saveResearchStudyConfig = async (user, configPayload) => {
    if (!isResearcherAuthorized(user)) {
      throw new AuthError(403, 'RESEARCHER_ACCESS_REQUIRED', 'Researcher authorization required.');
    }
    const writer = adminClient;
    if (!writer) {
      return { cloudSynced: false, config: { ...DEFAULT_STUDY_CONFIG, ...(configPayload || {}) } };
    }
    const merged = { ...DEFAULT_STUDY_CONFIG, ...(configPayload || {}) };
    const { error } = await writer.from('research_study_configs').upsert(
      {
        id: 'active',
        study_version: merged.studyVersion,
        task_version: merged.taskVersion,
        config_payload: merged,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    return { cloudSynced: !error, config: merged };
  };

  const getResearchParticipantState = async (userClient, userId) => {
    try {
      const [cfgRes, pRes, aRes] = await Promise.all([
        getResearchStudyConfig(userClient),
        userClient
          .from('research_participants')
          .select('*')
          .eq('user_id', userId)
          .order('locked_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        userClient.from('research_assessments').select('*').eq('user_id', userId),
      ]);

      if (pRes.error || aRes.error) {
        return { cloudReady: false, participant: null, config: cfgRes.config };
      }
      if (!pRes.data) {
        return { cloudReady: true, participant: null, config: cfgRes.config };
      }
      return {
        cloudReady: true,
        participant: mapParticipantRow(pRes.data, aRes.data || []),
        config: cfgRes.config,
      };
    } catch {
      return { cloudReady: false, participant: null, config: { ...DEFAULT_STUDY_CONFIG } };
    }
  };

  const saveResearchParticipantState = async (userClient, userId, participant) => {
    try {
      if (!participant || !participant.consent?.consented || !participant.consent?.adultConfirmed) {
        throw new AuthError(400, 'CONSENT_REQUIRED', 'Explicit adult informed consent is required.');
      }
      const existing = await userClient
        .from('research_participants')
        .select('participant_code,condition_order,withdrawn')
        .eq('user_id', userId)
        .eq('study_version', participant.studyVersion || DEFAULT_STUDY_CONFIG.studyVersion)
        .maybeSingle();

      if (existing.error && (existing.error.code === '42P01' || existing.error.code === 'PGRST205')) {
        return { cloudSynced: false, error: 'Research migration 0009 pending.' };
      }
      if (existing.data?.withdrawn) {
        throw new AuthError(409, 'PARTICIPANT_WITHDRAWN', 'Withdrawn study records cannot be modified.');
      }

      const participantCode =
        existing.data?.participant_code ||
        participant.participantCode ||
        generateStudyParticipantCode();

      let conditionOrder = existing.data?.condition_order || participant.conditionOrder;
      if (conditionOrder !== 'AB' && conditionOrder !== 'BA') {
        const listRes = adminClient
          ? await adminClient.from('research_participants').select('condition_order,withdrawn')
          : { data: [] };
        conditionOrder = assignBalancedConditionOrder(
          (listRes.data || []).map((r) => ({ conditionOrder: r.condition_order, withdrawn: r.withdrawn }))
        );
      }

      const row = {
        participant_code: participantCode,
        user_id: userId,
        study_version: String(participant.studyVersion || DEFAULT_STUDY_CONFIG.studyVersion),
        task_version: String(participant.taskVersion || DEFAULT_STUDY_CONFIG.taskVersion),
        condition_order: conditionOrder,
        locked_at: participant.lockedAt || new Date().toISOString(),
        interaction_modality: String(participant.interactionModality || 'voice'),
        consented: true,
        adult_confirmed: true,
        institutional_approval_confirmed: Boolean(participant.consent?.institutionalApprovalConfirmed),
        transcript_consent: Boolean(participant.consent?.transcriptConsent),
        consented_at: participant.consent?.consentedAt || new Date().toISOString(),
        condition_progress: participant.conditionProgress || {},
        pre_study_responses: participant.questionnaires?.preStudy ?? null,
        post_non_ai_responses: participant.questionnaires?.postNonAi ?? null,
        post_ai_responses: participant.questionnaires?.postAi ?? null,
        final_comparative_responses: participant.questionnaires?.finalComparative ?? null,
        protocol_deviations: Array.isArray(participant.protocolDeviations)
          ? participant.protocolDeviations.slice(0, 30)
          : [],
        withdrawn: Boolean(participant.withdrawn),
        withdrawn_at: participant.withdrawnAt ?? null,
        completed_at: participant.completedAt ?? null,
        updated_at: new Date().toISOString(),
      };

      const pUp = await userClient
        .from('research_participants')
        .upsert(row, { onConflict: 'participant_code' });
      if (pUp.error) {
        return { cloudSynced: false, error: pUp.error.message };
      }

      const assessmentRows = (Array.isArray(participant.assessments) ? participant.assessments : []).map((a) => ({
        id: String(a.id).slice(0, 100),
        participant_code: participantCode,
        user_id: userId,
        condition: a.condition === 'ai' ? 'ai' : 'non_ai',
        timing: a.timing === 'post' ? 'post' : 'pre',
        task_id: String(a.taskId).slice(0, 60),
        modality: String(a.modality || 'voice').slice(0, 30),
        duration_seconds: Math.max(0, Math.round(Number(a.durationSeconds) || 0)),
        transcript: participant.consent?.transcriptConsent && a.transcript ? String(a.transcript).slice(0, 4000) : null,
        speech_measurements: a.speechMeasurements || {},
        transcript_measurements: a.transcriptMeasurements || {},
        audio_measurements: a.audioMeasurements || {},
        availability: String(a.availability || 'available').slice(0, 40),
        rubric: a.rubric || null,
        captured_at: a.capturedAt || new Date().toISOString(),
      }));

      if (assessmentRows.length > 0) {
        const aUp = await userClient
          .from('research_assessments')
          .upsert(assessmentRows, { onConflict: 'participant_code,condition,timing,task_id' });
        if (aUp.error) {
          return { cloudSynced: false, error: aUp.error.message };
        }
      }

      return {
        cloudSynced: true,
        participant: mapParticipantRow(row, assessmentRows),
      };
    } catch (err) {
      if (err instanceof AuthError) throw err;
      return { cloudSynced: false, error: err instanceof Error ? err.message : 'Research sync error' };
    }
  };

  const withdrawResearchParticipant = async (userClient, userId, participantCode) => {
    try {
      await userClient
        .from('research_assessments')
        .delete()
        .eq('user_id', userId)
        .eq('participant_code', participantCode);
      const { error } = await userClient
        .from('research_participants')
        .update({
          withdrawn: true,
          withdrawn_at: new Date().toISOString(),
          pre_study_responses: null,
          post_non_ai_responses: null,
          post_ai_responses: null,
          final_comparative_responses: null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('participant_code', participantCode);
      if (error) {
        return { withdrawn: false, error: error.message };
      }
      return { withdrawn: true };
    } catch {
      return { withdrawn: false };
    }
  };

  const listAllResearchParticipantsForResearcher = async (user) => {
    if (!isResearcherAuthorized(user)) {
      throw new AuthError(
        403,
        'RESEARCHER_ACCESS_REQUIRED',
        'Authorized researcher privileges are required to view participant-level research data.'
      );
    }
    if (!adminClient) {
      return { cloudReady: false, participants: [], config: { ...DEFAULT_STUDY_CONFIG } };
    }
    try {
      const [cfgRes, pRes, aRes] = await Promise.all([
        getResearchStudyConfig(adminClient),
        adminClient.from('research_participants').select('*').order('locked_at', { ascending: false }).limit(200),
        adminClient.from('research_assessments').select('*').limit(800),
      ]);
      if (pRes.error || aRes.error) {
        return { cloudReady: false, participants: [], config: cfgRes.config };
      }
      const mapped = (pRes.data || []).map((row) => mapParticipantRow(row, aRes.data || []));
      return { cloudReady: true, participants: mapped, config: cfgRes.config };
    } catch {
      return { cloudReady: false, participants: [], config: { ...DEFAULT_STUDY_CONFIG } };
    }
  };

  const updateResearchManualReview = async (user, { participantCode, assessmentId, rubric }) => {
    if (!isResearcherAuthorized(user)) {
      throw new AuthError(403, 'RESEARCHER_ACCESS_REQUIRED', 'Researcher authorization required.');
    }
    if (!adminClient) {
      return { updated: false, error: 'SUPABASE_SERVICE_ROLE_KEY not configured on backend.' };
    }
    const { error } = await adminClient
      .from('research_assessments')
      .update({
        rubric: {
          ...rubric,
          ratedBy: 'human',
          reviewedAt: new Date().toISOString(),
        },
      })
      .eq('id', assessmentId)
      .eq('participant_code', participantCode);
    return { updated: !error, error: error?.message || null };
  };

  return {
    env,
    verifyToken,
    getProfile,
    upsertProfile,
    listSessions,
    saveSession,
    updateSessionFeedback,
    getLearningState,
    saveLearningState,
    clearLearningState,
    getPracticeState,
    savePracticeState,
    clearPracticeState,
    getAdaptiveRoleplayState,
    saveAdaptiveRoleplayState,
    clearAdaptiveRoleplayState,
    getUnifiedAnalyticsSummary,
    getResearchStudyConfig,
    saveResearchStudyConfig,
    getResearchParticipantState,
    saveResearchParticipantState,
    withdrawResearchParticipant,
    listAllResearchParticipantsForResearcher,
    updateResearchManualReview,
    deleteSession,
    deleteAllSessions,
    deleteAccount,
  };
}
