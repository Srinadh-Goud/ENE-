import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupabaseAuthHelper, AuthError } from '../server/auth/supabaseServer.mjs';
import { EducationalAnalysisService } from '../server/education/educationalAnalyzer.mjs';
import { createAppServer } from '../server/index.mjs';
import {
  buildValidatedFeedbackRecord,
  prepareConversationForAnalysis,
} from '../shared/educationalAnalysis.mjs';
import { SpeechAnalyticsSession } from '../src/analytics/speechAnalyticsEngine.ts';
import {
  attachFeedbackToSession,
  createInitialMemoryState,
  exportStudyDataJson,
  recordCompletedSession,
} from '../src/storage/learnerMemory.ts';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, v);
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

test('Missing and short transcripts return insufficient_data without calling AI provider', async () => {
  let providerCalls = 0;
  const service = new EducationalAnalysisService({
    generateAnalysisJson: async () => {
      providerCalls += 1;
      return '{}';
    },
  });

  const emptyRes = await service.analyzeSession({
    sessionId: 'sess-empty',
    profile: { nativeLanguage: 'English', correctionMode: 'balanced', englishLevel: 'Intermediate' },
    transcripts: [],
  });
  assert.equal(emptyRes.analysisStatus, 'insufficient_data');
  assert.equal(providerCalls, 0);

  const oneWordRes = await service.analyzeSession({
    sessionId: 'sess-short',
    profile: { nativeLanguage: 'English', correctionMode: 'balanced', englishLevel: 'Intermediate' },
    transcripts: [{ id: '1', turnId: 1, role: 'user', text: 'Hello', finalized: true, timestamp: 1000 }],
  });
  assert.equal(oneWordRes.analysisStatus, 'insufficient_data');
  assert.equal(providerCalls, 0);
});

test('Structured validator prunes unsupported grammar hallucinations, deduplicates turns, enforces mode caps, and keeps native explanations', () => {
  const prepared = prepareConversationForAnalysis([
    { id: 't1', turnId: 1, role: 'tutor', text: 'What did you do yesterday?', finalized: true, timestamp: 1000 },
    { id: 'u1', turnId: 2, role: 'user', text: 'Yesterday I go to the college and meet friends.', finalized: true, timestamp: 2000 },
    // Duplicate finalized turnId must not inflate word counts
    { id: 'u1-dup', turnId: 2, role: 'user', text: 'Yesterday I go to the college and meet friends.', finalized: true, timestamp: 2100 },
    { id: 'u2', turnId: 3, role: 'user', text: 'I also discuss about my project.', finalized: true, timestamp: 3000 },
  ]);

  assert.equal(prepared.learnerTurnCount, 2);
  assert.equal(prepared.learnerWordCount, 15);

  const rawOutput = {
    conversationSummary: 'You talked clearly about visiting college and discussing your project.',
    strengths: [
      { point: 'Clear daily topic flow', evidenceQuote: 'Yesterday I go to the college and meet friends.' },
      { point: 'Invented quote should drop', evidenceQuote: 'I flew to Mars yesterday.' },
    ],
    grammarCorrections: [
      {
        originalSentence: 'Yesterday I go to the college and meet friends.',
        correctedSentence: 'Yesterday I went to college and met my friends.',
        category: 'verb_tense',
        distinction: 'grammar_error',
        explanationEnglish: 'Use past tense "went" and "met" for yesterday.',
        explanationNative: 'నిన్న జరిగిన విషయం కాబట్టి "went" మరియు "met" వాడాలి.',
        additionalExample: 'Yesterday I went to the store.',
        suggestedPractice: 'Describe three things you did yesterday.',
      },
      {
        originalSentence: 'I also discuss about my project.',
        correctedSentence: 'I also discussed my project.',
        category: 'prepositions',
        distinction: 'grammar_error',
        explanationEnglish: 'Use "discussed" without "about".',
        explanationNative: '"discuss" తర్వాత "about" అవసరం లేదు.',
        additionalExample: 'We discussed the plan.',
        suggestedPractice: 'Write two sentences with "discussed".',
      },
      {
        originalSentence: 'Sentence the learner never actually spoke.',
        correctedSentence: 'Fixed sentence.',
        category: 'articles',
        distinction: 'grammar_error',
        explanationEnglish: 'Fabricated hallucination.',
      },
    ],
    naturalAlternatives: [
      {
        learnerSentence: 'I also discuss about my project.',
        improvedAlternative: 'I also talked through my project updates.',
        improvementType: 'optional_vocabulary',
        reason: 'Sounds smooth in casual or workplace updates.',
      },
    ],
    vocabularyRecommendations: [
      {
        wordOrExpression: 'project updates',
        sourceType: 'recommended_upgrade',
        proficiencyFit: 'Intermediate',
        simpleMeaning: 'Recent progress on work or study.',
        contextualExample: 'Let me share my project updates.',
        explanationNative: 'ప్రాజెక్ట్ పురోగతి వివరాలు.',
        appropriateUsage: 'Meetings and casual updates',
      },
    ],
    contentObservations: [
      {
        observationType: 'everyday_coherence',
        assessment: 'Connected sequence of yesterday activities.',
        evidenceQuote: 'Yesterday I go to the college and meet friends.',
        factualVerificationStatus: 'personal_opinion',
      },
    ],
    speechObservations: [],
    improvementPriorities: ['Check past tense verbs for yesterday events'],
    recommendedExercises: [
      {
        title: 'Yesterday Recap',
        instruction: 'Speak 3 sentences about yesterday using past tense.',
        targetArea: 'Verb tense',
      },
    ],
  };

  // Missing E1 analytics + gentle mode caps (max 2 grammar, drops hallucinated quote + unsupported grammar)
  const gentleValidated = buildValidatedFeedbackRecord({
    rawModelOutput: rawOutput,
    preparedTranscript: prepared,
    profile: { nativeLanguage: 'Telugu', correctionMode: 'conversation_first', englishLevel: 'Intermediate', tutorId: 'maya' },
    sessionId: 'sess-val-1',
    analytics: null,
    modelName: 'gemini-2.5-flash',
  });

  assert.equal(gentleValidated.analysisStatus, 'completed');
  assert.equal(gentleValidated.strengths.length, 1);
  assert.equal(gentleValidated.grammarCorrections.length, 2);
  assert.ok(gentleValidated.grammarCorrections[0].explanationNative?.includes('నిన్న'));
  assert.equal(gentleValidated.dataQuality.phaseE1Available, false);
  assert.equal(gentleValidated.availability.speechIntegration, 'unavailable');
  assert.ok(gentleValidated.dataQuality.notes.some((n) => n.includes('unverified grammar')));
});

test('EducationalAnalysisService supports multilingual Telugu speech, E1 integration, and prevents duplicate requests', async () => {
  let apiCallCount = 0;
  const service = new EducationalAnalysisService({
    generateAnalysisJson: async () => {
      apiCallCount += 1;
      await new Promise((r) => setTimeout(r, 25));
      return JSON.stringify({
        conversationSummary: 'Natural bilingual practice mixing Telugu and English.',
        strengths: [{ point: 'Maintained flow naturally', evidenceQuote: 'Today morning nenu college ki vellanu and presented my work.' }],
        grammarCorrections: [],
        naturalAlternatives: [
          {
            learnerSentence: 'Today morning nenu college ki vellanu and presented my work.',
            improvedAlternative: 'This morning I went to college and presented my work.',
            improvementType: 'optional_vocabulary',
            reason: '"This morning" is preferred over "Today morning".',
            explanationNative: '"Today morning" బదులు "This morning" సహజంగా ఉంటుంది.',
          },
        ],
        vocabularyRecommendations: [],
        contentObservations: [
          {
            observationType: 'everyday_coherence',
            assessment: 'Intentional Telugu-English mixing conveyed the morning event clearly.',
            factualVerificationStatus: 'personal_opinion',
          },
        ],
        speechObservations: [
          {
            metricKey: 'speakingRateWpm',
            measuredSummary: 'Speaking rate omitted due to mixed Telugu/English wording.',
            cautiousGuidance: 'Speak at whatever pace feels comfortable as you transition between languages.',
            reliable: true,
          },
        ],
        improvementPriorities: ['Use "This morning" instead of "Today morning"'],
        recommendedExercises: [
          {
            title: 'Morning Transition Practice',
            instruction: 'Retell your morning in 2 English sentences.',
            targetArea: 'Time expressions',
          },
        ],
      });
    },
  });

  const e1Session = new SpeechAnalyticsSession(1000, { useWorker: false });
  const e1 = e1Session.finalize({
    sessionId: 'sess-bilingual',
    endedAtMs: 11_000,
    tutorId: 'maya',
    nativeLanguage: 'Telugu',
    participantId: 'P-BI',
    learnerIdPresent: true,
    transcriptConsent: true,
    analyticsConsent: true,
    studyConsent: true,
    transcripts: [
      { id: '1', turnId: 1, role: 'user', text: 'Today morning nenu college ki vellanu and presented my work.', finalized: true, timestamp: 3000 },
    ],
  });

  const payload = {
    sessionId: 'sess-bilingual',
    scopeKey: 'user:test-1',
    profile: { nativeLanguage: 'Telugu', correctionMode: 'balanced', englishLevel: 'Intermediate', tutorId: 'maya' },
    transcripts: [
      { id: '1', turnId: 1, role: 'user', text: 'Today morning nenu college ki vellanu and presented my work.', finalized: true, timestamp: 3000 },
    ],
    analytics: e1,
  };

  // Concurrent identical calls coalesce + subsequent call uses cache -> only 1 provider call
  const [r1, r2] = await Promise.all([service.analyzeSession(payload), service.analyzeSession(payload)]);
  const r3 = await service.analyzeSession(payload);

  assert.equal(apiCallCount, 1);
  assert.equal(r1.analysisStatus, 'completed');
  assert.equal(r2.analysisTimestamp, r1.analysisTimestamp);
  assert.equal(r3.analysisTimestamp, r1.analysisTimestamp);
  assert.equal(r1.naturalAlternatives[0].improvementType, 'optional_vocabulary');
});

test('EducationalAnalysisService handles provider errors, timeouts, quota 429, and invalid JSON cleanly', async () => {
  const samplePayload = {
    sessionId: 'sess-err',
    profile: { nativeLanguage: 'English', correctionMode: 'balanced', englishLevel: 'Intermediate' },
    transcripts: [{ id: '1', turnId: 1, role: 'user', text: 'I am practicing speaking English today.', finalized: true, timestamp: 1000 }],
  };

  const missingKeySvc = new EducationalAnalysisService({ apiKey: '' });
  const resMissing = await missingKeySvc.analyzeSession(samplePayload);
  assert.equal(resMissing.analysisStatus, 'provider_unavailable');

  const rateLimitedSvc = new EducationalAnalysisService({
    generateAnalysisJson: async () => {
      throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
    },
  });
  const resQuota = await rateLimitedSvc.analyzeSession({ ...samplePayload, sessionId: 'sess-q' });
  assert.equal(resQuota.analysisStatus, 'rate_limited');

  const invalidJsonSvc = new EducationalAnalysisService({
    generateAnalysisJson: async () => '{not valid json',
  });
  const resInvalid = await invalidJsonSvc.analyzeSession({ ...samplePayload, sessionId: 'sess-badjson' });
  assert.equal(resInvalid.analysisStatus, 'invalid_response');

  const timeoutSvc = new EducationalAnalysisService({
    timeoutMs: 30,
    generateAnalysisJson: async () => new Promise((r) => setTimeout(() => r('{}'), 200)),
  });
  const resTimeout = await timeoutSvc.analyzeSession({ ...samplePayload, sessionId: 'sess-to' });
  assert.equal(resTimeout.analysisStatus, 'timeout');
});

test('Consent enforcement and API route isolate users and strip PII from HAI exports', async () => {
  const storage = new MemoryStorage();
  let state = createInitialMemoryState();
  state.profile.learnerName = 'Confidential Name';
  state.studyConsent = true;
  state.feedbackConsent = false;

  state = recordCompletedSession(
    state,
    {
      startedAtMs: 5000,
      endedAtMs: 15_000,
      profile: state.profile,
      transcripts: [{ id: '1', turnId: 1, role: 'user', text: 'Confidential spoken line', finalized: true, timestamp: 6000 }],
      status: 'completed',
    },
    storage
  );

  const prepared = prepareConversationForAnalysis(state.sessions[0].transcripts);
  const sampleFeedback = buildValidatedFeedbackRecord({
    rawModelOutput: {
      conversationSummary: 'Summary without PII.',
      strengths: [{ point: 'Clear speech', evidenceQuote: 'Confidential spoken line' }],
      grammarCorrections: [],
      naturalAlternatives: [],
      vocabularyRecommendations: [],
      contentObservations: [],
      speechObservations: [],
      improvementPriorities: ['Keep practicing'],
      recommendedExercises: [],
    },
    preparedTranscript: prepared,
    profile: state.profile,
    sessionId: state.sessions[0].id,
    modelName: 'gemini-2.5-flash',
  });

  // feedbackConsent=false blocks attachment to stored session
  state = attachFeedbackToSession(state, state.sessions[0].id, sampleFeedback, false, storage);
  assert.equal(state.sessions[0].feedback, null);

  // When consented, attachFeedbackToSession stores it, while exportStudyDataJson omits PII & quotes
  state.feedbackConsent = true;
  state = attachFeedbackToSession(state, state.sessions[0].id, sampleFeedback, true, storage);
  assert.ok(state.sessions[0].feedback);

  const studyJson = exportStudyDataJson(state);
  const parsedStudy = JSON.parse(studyJson);
  assert.equal(parsedStudy.studySchemaVersion, 3);
  assert.equal(parsedStudy.sessions[0].educationalFeedbackSummary.strengthCount, 1);
  assert.equal(studyJson.includes('Confidential Name'), false);
  assert.equal(studyJson.includes('Confidential spoken line'), false);

  // Backend HTTP /api/analyze-session isolates authenticated vs invalid tokens & caches
  const fakeAuth = {
    env: {
      authConfigured: true,
      googleOAuthConfigured: false,
      adminConfigured: false,
      guestMaxSessionsPerHour: 5,
      guestMaxSessionSeconds: 600,
    },
    verifyToken: async (tok) => {
      if (tok === 'valid-alice') {
        return { user: { id: 'alice-id', email: 'alice@example.com' }, userClient: 'alice-client' };
      }
      throw new AuthError(401, 'INVALID_TOKEN', 'Invalid token');
    },
    updateSessionFeedback: async (_client, userId) => {
      assert.equal(userId, 'alice-id');
      return { feedbackPersisted: true };
    },
  };

  const srv = await createAppServer({
    port: 0,
    authHelper: fakeAuth,
    educationalAnalyzer: new EducationalAnalysisService({
      generateAnalysisJson: async () =>
        JSON.stringify({
          conversationSummary: 'Good short exchange.',
          strengths: [],
          grammarCorrections: [],
          naturalAlternatives: [],
          vocabularyRecommendations: [],
          contentObservations: [],
          speechObservations: [],
          improvementPriorities: [],
          recommendedExercises: [],
        }),
    }),
  });

  try {
    const badAuth = await fetch(`http://127.0.0.1:${srv.port}/api/analyze-session`, {
      method: 'POST',
      headers: { Authorization: 'Bearer bad-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', transcripts: [] }),
    });
    assert.equal(badAuth.status, 401);

    const okAlice = await fetch(`http://127.0.0.1:${srv.port}/api/analyze-session`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-alice', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'sess-http-1',
        profile: { nativeLanguage: 'English', correctionMode: 'balanced', englishLevel: 'Intermediate' },
        transcripts: [{ id: '1', turnId: 1, role: 'user', text: 'I am preparing for an interview.', finalized: true, timestamp: 1000 }],
        consent: { transcriptConsent: true, analyticsConsent: true, feedbackConsent: true, studyConsent: false },
      }),
    });
    assert.equal(okAlice.status, 200);
    const body = await okAlice.json();
    assert.equal(body.feedbackPersisted, true);
    assert.equal(body.feedback.analysisStatus, 'completed');
  } finally {
    await srv.closeAll();
  }

  // Supabase fallback when feedback_summary column doesn't exist yet
  const supaHelper = createSupabaseAuthHelper({
    env: { url: 'https://x.supabase.co', anonKey: 'a', serviceRoleKey: '', authConfigured: true, adminConfigured: false, googleOAuthConfigured: false },
    createClient: () => ({}),
  });
  const missingCol = await supaHelper.updateSessionFeedback(
    {
      from: () => ({
        update: () => ({
          eq: () => ({
            eq: async () => ({ error: { code: 'PGRST204', message: "Could not find the 'feedback_summary' column" } }),
          }),
        }),
      }),
    },
    'u1',
    's1',
    sampleFeedback
  );
  assert.equal(missingCol.feedbackPersisted, false);
});
