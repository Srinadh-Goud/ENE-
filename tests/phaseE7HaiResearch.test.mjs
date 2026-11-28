import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AuthError,
  createSupabaseAuthHelper,
  isResearcherAuthorized,
} from '../server/auth/supabaseServer.mjs';
import { StudyAssessmentService } from '../server/education/studyAssessmentService.mjs';
import { createAppServer } from '../server/index.mjs';
import {
  INFORMED_CONSENT_DISCLOSURE,
  NEUTRAL_METHOD_CHOICES,
  NON_AI_BASELINE_UNITS,
  RESEARCH_CODEBOOK,
  STUDY_METHODOLOGY_VERSION,
  assignBalancedConditionOrder,
  computeMetricDescriptiveStats,
  computeResearchStudyAnalytics,
  exportResearchStudyCsv,
  exportResearchStudyJson,
  generateStudyParticipantCode,
  getBaselineUnit,
  validateFinalComparativeQuestionnaire,
  validatePostConditionQuestionnaire,
  validatePreStudyResponses,
} from '../shared/haiResearch.mjs';
import {
  createInitialResearchLabStore,
  enrollStudyParticipant,
  upsertParticipantInStore,
} from '../src/research/researchStorage.ts';

function makeSyntheticFixtureParticipant({
  code,
  order,
  nonAiPreDur = 40,
  nonAiPostDur = 44,
  aiPreDur = 42,
  aiPostDur = 58,
  nonAiPostWpm = 100,
  aiPostWpm = 112,
  aiPostRating = 4,
  nonAiPostRating = 3,
  withdrawn = false,
  incomplete = false,
  pref = 'Both equally',
}) {
  return {
    participantCode: code,
    studyVersion: 'pilot-test-fixture',
    taskVersion: 'parallel-v1',
    conditionOrder: order,
    lockedAt: '2026-11-28T08:00:00.000Z',
    interactionModality: 'voice',
    consent: {
      consented: true,
      adultConfirmed: true,
      institutionalApprovalConfirmed: true,
      transcriptConsent: false,
      consentedAt: '2026-11-28T08:00:00.000Z',
    },
    conditionProgress: {
      nonAiPracticeSeconds: 300,
      aiPracticeSeconds: 300,
      aiFeaturesUsed: ['voice'],
      currentStep: incomplete ? 'block1_practice' : 'completed',
    },
    assessments: incomplete
      ? []
      : [
          {
            id: `${code}-nonai-pre`,
            taskId: 'task-pre-a',
            condition: 'non_ai',
            timing: 'pre',
            modality: 'voice',
            speechMeasurements: { learnerSpeakingSeconds: nonAiPreDur, pauseFrequencyPerSpeakingMinute: 3.5 },
            transcriptMeasurements: { speakingRateWpm: 96, speakingRateReliable: true },
            rubric: { overallClarityRating: 3, ratedBy: 'ai' },
          },
          {
            id: `${code}-nonai-post`,
            taskId: 'task-post-a',
            condition: 'non_ai',
            timing: 'post',
            modality: 'voice',
            speechMeasurements: { learnerSpeakingSeconds: nonAiPostDur, pauseFrequencyPerSpeakingMinute: 3.2 },
            transcriptMeasurements: { speakingRateWpm: nonAiPostWpm, speakingRateReliable: true },
            rubric: { overallClarityRating: nonAiPostRating, ratedBy: 'ai' },
          },
          {
            id: `${code}-ai-pre`,
            taskId: 'task-pre-b',
            condition: 'ai',
            timing: 'pre',
            modality: 'voice',
            speechMeasurements: { learnerSpeakingSeconds: aiPreDur, pauseFrequencyPerSpeakingMinute: 3.4 },
            transcriptMeasurements: { speakingRateWpm: 98, speakingRateReliable: true },
            rubric: { overallClarityRating: 3, ratedBy: 'ai' },
          },
          {
            id: `${code}-ai-post`,
            taskId: 'task-post-b',
            condition: 'ai',
            timing: 'post',
            modality: 'voice',
            speechMeasurements: { learnerSpeakingSeconds: aiPostDur, pauseFrequencyPerSpeakingMinute: 2.6 },
            transcriptMeasurements: { speakingRateWpm: aiPostWpm, speakingRateReliable: true },
            rubric: { overallClarityRating: aiPostRating, ratedBy: 'ai' },
          },
        ],
    questionnaires: {
      preStudy: {
        selfProficiency: 'Intermediate',
        speakingFrequency: 'Sometimes (2–3 days)',
        priorAiExperience: 'None',
        speakingComfort: '3',
      },
      postNonAi: incomplete
        ? null
        : {
            easyToUse: 4,
            instructionsClear: 4,
            comfortableExpressing: 3,
            practicedEffectively: 3,
            understoodImprovements: 3,
            useAgain: 3,
          },
      postAi: incomplete
        ? null
        : {
            easyToUse: 5,
            instructionsClear: 4,
            comfortableExpressing: 4,
            practicedEffectively: 4,
            understoodImprovements: 5,
            useAgain: 4,
          },
      finalComparative: incomplete
        ? null
        : {
            preferredMethod: pref,
            moreHelpfulMethod: pref,
            moreNaturalMethod: pref,
            identifiedDifficultiesMethod: pref,
          },
    },
    protocolDeviations: [],
    withdrawn,
    withdrawnAt: withdrawn ? '2026-11-28T09:00:00.000Z' : null,
    completedAt: incomplete ? null : '2026-11-28T08:40:00.000Z',
  };
}

test('Consent disclosure, pseudonymous participant IDs, and balanced AB/BA sequence allocation work reliably', () => {
  assert.match(INFORMED_CONSENT_DISCLOSURE.storageAndAccess, /NOT claimed to be completely anonymous/i);
  const code = generateStudyParticipantCode(() => 0.25);
  assert.match(code, /^HAI-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // Counterbalanced AB / BA assignment skips withdrawn participants
  assert.equal(assignBalancedConditionOrder([]), 'AB');
  assert.equal(assignBalancedConditionOrder([{ conditionOrder: 'AB', withdrawn: false }]), 'BA');
  assert.equal(
    assignBalancedConditionOrder([
      { conditionOrder: 'AB', withdrawn: false },
      { conditionOrder: 'AB', withdrawn: true },
    ]),
    'BA'
  );

  // Enrollment avoids silent duplicate creation once enrolled
  let store = createInitialResearchLabStore();
  store = enrollStudyParticipant(store, {
    adultConfirmed: true,
    institutionalApprovalConfirmed: true,
    transcriptConsent: false,
  });
  const firstCode = store.activeParticipantCode;
  assert.ok(firstCode);
  store = enrollStudyParticipant(store, {
    adultConfirmed: true,
    institutionalApprovalConfirmed: true,
    transcriptConsent: true,
  });
  assert.equal(store.activeParticipantCode, firstCode);
  assert.equal(store.participants.length, 1);
});

test('Non-AI baseline provides genuine static educational material without generative AI dependencies', () => {
  assert.ok(Object.keys(NON_AI_BASELINE_UNITS).length >= 2);
  const unit = getBaselineUnit('everyday_communication');
  assert.ok(unit.referenceSentences.length >= 2);
  assert.ok(unit.grammarNotes.length >= 1);
  assert.ok(unit.vocabularyExamples.length >= 2);
  assert.ok(unit.selfExercises.length >= 1);
});

test('Questionnaire validators enforce complete 1-5 agreement scales and neutral comparative options', () => {
  assert.equal(validatePreStudyResponses({}).valid, false);
  assert.equal(
    validatePreStudyResponses({
      selfProficiency: 'Intermediate',
      speakingFrequency: 'Sometimes (2–3 days)',
      priorAiExperience: 'None',
      speakingComfort: '3',
    }).valid,
    true
  );

  assert.equal(validatePostConditionQuestionnaire({ easyToUse: 6 }).valid, false);
  assert.equal(
    validatePostConditionQuestionnaire({
      easyToUse: 4,
      instructionsClear: 5,
      comfortableExpressing: 3,
      practicedEffectively: 4,
      understoodImprovements: 4,
      useAgain: 4,
    }).valid,
    true
  );

  assert.ok(NEUTRAL_METHOD_CHOICES.includes('No preference'));
  assert.ok(NEUTRAL_METHOD_CHOICES.includes('Both equally'));
  assert.equal(validateFinalComparativeQuestionnaire({}).valid, false);
  assert.equal(
    validateFinalComparativeQuestionnaire({
      preferredMethod: 'No preference',
      moreHelpfulMethod: 'Both equally',
      moreNaturalMethod: 'Neither',
      identifiedDifficultiesMethod: 'ENE AI-Assisted Practice',
    }).valid,
    true
  );
});

test('Comparative descriptive statistics compute exact paired differences and exclude withdrawn/incomplete pairs', () => {
  const statsEmpty = computeMetricDescriptiveStats([]);
  assert.equal(statsEmpty.n, 0);
  assert.equal(statsEmpty.mean, null);

  const p1 = makeSyntheticFixtureParticipant({
    code: 'HAI-SYN1-0001',
    order: 'AB',
    nonAiPostDur: 40,
    aiPostDur: 60, // diff = +20
    nonAiPostWpm: 100,
    aiPostWpm: 110, // diff = +10
    pref: 'ENE AI-Assisted Practice',
  });
  const p2 = makeSyntheticFixtureParticipant({
    code: 'HAI-SYN2-0002',
    order: 'BA',
    nonAiPostDur: 50,
    aiPostDur: 54, // diff = +4
    nonAiPostWpm: 110,
    aiPostWpm: 106, // diff = -4
    pref: 'Both equally',
  });
  const pIncomplete = makeSyntheticFixtureParticipant({
    code: 'HAI-SYN3-INC1',
    order: 'AB',
    incomplete: true,
  });
  const pWithdrawn = makeSyntheticFixtureParticipant({
    code: 'HAI-SYN4-WTH1',
    order: 'BA',
    withdrawn: true,
  });

  const analytics = computeResearchStudyAnalytics([p1, p2, pIncomplete, pWithdrawn]);

  assert.equal(analytics.methodologyVersion, STUDY_METHODOLOGY_VERSION);
  assert.equal(analytics.consentedParticipants, 3); // withdrawn excluded from consented pool
  assert.equal(analytics.withdrawnParticipants, 1);
  assert.equal(analytics.completedParticipants, 2);
  assert.equal(analytics.incompleteParticipants, 1);

  const durComp = analytics.pairedComparisons.speakingDurationSeconds;
  assert.equal(durComp.pairedPostCount, 2); // incomplete pair excluded!
  assert.equal(durComp.nonAiPostStats.mean, 45);
  assert.equal(durComp.aiPostStats.mean, 57);
  assert.equal(durComp.pairedPostMeanDiff, 12); // (+20 + +4)/2 = +12

  const wpmComp = analytics.pairedComparisons.speakingRateWpm;
  assert.equal(wpmComp.pairedPostMeanDiff, 3); // (+10 + -4)/2 = +3

  assert.equal(analytics.preferenceDistribution['ENE AI-Assisted Practice'], 1);
  assert.equal(analytics.preferenceDistribution['Both equally'], 1);

  // Exports exclude withdrawn records and preserve codebook cleanly
  const csv = exportResearchStudyCsv([p1, pWithdrawn]);
  assert.match(csv, /HAI-SYN1-0001/);
  assert.doesNotMatch(csv, /HAI-SYN4-WTH1/);

  const jsonStr = exportResearchStudyJson([p1, pWithdrawn]);
  const jsonObj = JSON.parse(jsonStr);
  assert.equal(jsonObj.codebook.length, RESEARCH_CODEBOOK.length);
  assert.equal(jsonObj.participants.length, 1);
});

test('Standardized StudyAssessmentService blinds condition labels and handles provider errors safely', async () => {
  let seenPrompt = '';
  const evalSvc = new StudyAssessmentService({
    generateJson: async ({ prompt }) => {
      seenPrompt = prompt;
      return JSON.stringify({
        overallClarityRating: 4,
        taskRelevanceNote: 'Addressed all three prompt points clearly.',
        topicCoverageNote: 'Included concrete hobby and improvement plan.',
        logicalOrganizationNote: 'Sequential beginning and closing.',
        grammarObservation: 'Minor preposition slip only.',
        vocabularyFitNote: 'Clear everyday phrasing.',
        factualAccuracyStatus: 'not_applicable',
      });
    },
  });

  const res = await evalSvc.evaluateSpeakingAssessment({
    taskInstruction: 'Describe a useful skill or hobby you practice regularly.',
    transcript: 'I practice cooking every weekend because it helps me relax and share meals.',
  });
  assert.equal(res.status, 'ok');
  assert.match(seenPrompt, /Condition is intentionally undisclosed/);
  assert.equal(res.rubric.overallClarityRating, 4);
  assert.equal(res.rubric.ratedBy, 'ai');

  const offlineSvc = new StudyAssessmentService({ apiKey: '' });
  const offRes = await offlineSvc.evaluateSpeakingAssessment({
    taskInstruction: 'Test prompt',
    transcript: 'I spoke about my daily walk.',
  });
  assert.equal(offRes.status, 'provider_unavailable');
  assert.equal(offRes.rubric, null);
});

test('Researcher authorization blocks non-researchers (403) while enforcing user isolation and withdrawal deletion', async () => {
  process.env.RESEARCHER_EMAILS = 'pi.researcher@university.edu';
  assert.equal(
    isResearcherAuthorized({ email: 'pi.researcher@university.edu', app_metadata: {} }),
    true
  );
  assert.equal(
    isResearcherAuthorized({ email: 'student.learner@university.edu', app_metadata: {} }),
    false
  );
  assert.equal(
    isResearcherAuthorized({ email: 'other@university.edu', app_metadata: { role: 'researcher' } }),
    true
  );

  const synthP = makeSyntheticFixtureParticipant({ code: 'HAI-AUTH-1', order: 'AB' });
  const withdrawnSet = new Set();

  const mockAuth = {
    env: { authConfigured: true, googleOAuthConfigured: false, adminConfigured: false, guestMaxSessionsPerHour: 10, guestMaxSessionSeconds: 300 },
    verifyToken: async (token) => {
      if (token === 'token-student') {
        return { user: { id: 'stu-1', email: 'student.learner@university.edu', app_metadata: {} }, userClient: {} };
      }
      if (token === 'token-researcher') {
        return { user: { id: 'res-1', email: 'pi.researcher@university.edu', app_metadata: {} }, userClient: {} };
      }
      throw new AuthError(401, 'AUTH_REQUIRED', 'Auth required');
    },
    getResearchParticipantState: async (_client, userId) => ({
      cloudReady: true,
      participant: userId === 'stu-1' && !withdrawnSet.has('HAI-AUTH-1') ? synthP : null,
      config: { studyVersion: 'pilot-2026.1' },
    }),
    withdrawResearchParticipant: async (_client, _userId, code) => {
      withdrawnSet.add(code);
      return { withdrawn: true };
    },
    listAllResearchParticipantsForResearcher: async (user) => {
      if (!isResearcherAuthorized(user)) {
        throw new AuthError(403, 'RESEARCHER_ACCESS_REQUIRED', 'Forbidden');
      }
      return { cloudReady: true, participants: [synthP], config: { studyVersion: 'pilot-2026.1' } };
    },
    saveResearchStudyConfig: async (user, cfg) => {
      if (!isResearcherAuthorized(user)) {
        throw new AuthError(403, 'RESEARCHER_ACCESS_REQUIRED', 'Forbidden');
      }
      return { cloudSynced: true, config: cfg };
    },
  };

  const { server, port } = await createAppServer({ host: '127.0.0.1', port: 0, authHelper: mockAuth });
  try {
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Ordinary learner cannot read aggregate researcher dashboard (403) or mutate study config (403)
    const stuDash = await fetch(`${baseUrl}/api/research/dashboard`, {
      headers: { Authorization: 'Bearer token-student' },
    });
    assert.equal(stuDash.status, 403);

    const stuCfg = await fetch(`${baseUrl}/api/research/config`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer token-student', 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: { practiceDurationMinutes: 99 } }),
    });
    assert.equal(stuCfg.status, 403);

    // 2. Authorized researcher gets 200 dashboard dataset
    const resDash = await fetch(`${baseUrl}/api/research/dashboard`, {
      headers: { Authorization: 'Bearer token-researcher' },
    });
    assert.equal(resDash.status, 200);
    const dashJson = await resDash.json();
    assert.equal(dashJson.participants.length, 1);

    // 3. Learner self-enrollment + withdrawal works cleanly
    const meBefore = await fetch(`${baseUrl}/api/research/me`, {
      headers: { Authorization: 'Bearer token-student' },
    });
    const meBeforeJson = await meBefore.json();
    assert.equal(meBeforeJson.isResearcher, false);
    assert.equal(meBeforeJson.participant.participantCode, 'HAI-AUTH-1');

    const withdrawRes = await fetch(`${baseUrl}/api/research/withdraw`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-student', 'Content-Type': 'application/json' },
      body: JSON.stringify({ participantCode: 'HAI-AUTH-1' }),
    });
    assert.equal((await withdrawRes.json()).withdrawn, true);

    const meAfter = await fetch(`${baseUrl}/api/research/me`, {
      headers: { Authorization: 'Bearer token-student' },
    });
    assert.equal((await meAfter.json()).participant, null);
  } finally {
    delete process.env.RESEARCHER_EMAILS;
    await new Promise((r) => server.close(r));
  }

  // Missing 0009 DB table graceful fallback check
  const missingTableClient = {
    from() {
      return {
        select() { return this; },
        eq() { return this; },
        order() { return this; },
        limit() { return this; },
        maybeSingle() { return Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'table missing' } }); },
      };
    },
  };
  const helper = createSupabaseAuthHelper({ url: 'https://x.supabase.co', anonKey: 'anon' });
  const cloudMissing = await helper.getResearchParticipantState(missingTableClient, 'stu-1');
  assert.equal(cloudMissing.cloudReady, false);
  assert.equal(cloudMissing.participant, null);
});
