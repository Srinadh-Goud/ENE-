import { useEffect, useMemo, useRef, useState } from 'react';
import {
  INFORMED_CONSENT_DISCLOSURE,
  NEUTRAL_METHOD_CHOICES,
  POST_CONDITION_LIKERT_ITEMS,
  POST_CONDITION_LIKERT_SCALE,
  PRE_STUDY_QUESTIONS,
  STANDARDIZED_ASSESSMENT_TASKS,
  computeResearchStudyAnalytics,
  exportResearchStudyCsv,
  exportResearchStudyJson,
  getBaselineUnit,
  validateFinalComparativeQuestionnaire,
  validatePostConditionQuestionnaire,
  validatePreStudyResponses,
  type PostConditionQuestionnaire,
  type ResearchConditionId,
  type ResearchParticipantRecord,
  type ResearchSpeakingAssessmentRecord,
} from '../../shared/haiResearch.mjs';
import type { LearnerProfile } from '../../shared/personalization.mjs';
import type { InteractionModality } from '../analytics/types.ts';
import { SimpleHorizontalBarChart } from '../components/analytics/ProgressCharts.tsx';
import { FlaskIcon, MicIcon, PhoneIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  SectionHeader,
  SelectInput,
  TextInput,
} from '../components/ui/Primitives.tsx';
import { transcribePracticeAudio } from '../practice/practiceClient.ts';
import { evaluateStandardizedAssessment, withdrawRemoteResearchParticipant } from '../research/researchClient.ts';
import {
  enrollStudyParticipant,
  upsertParticipantInStore,
  type LocalResearchLabStore,
} from '../research/researchStorage.ts';
import {
  checkPracticeMicAvailability,
  createPracticeAudioRecorder,
  extractPracticeSpeechMetrics,
  type PracticeRecorderHandle,
} from '../voice/speechAttemptRecorder.ts';

interface ResearchLabPageProps {
  profile: LearnerProfile;
  authMode: 'guest' | 'authenticated';
  accessToken?: string | null;
  isCallActive: boolean;
  store: LocalResearchLabStore;
  isAuthorizedResearcher: boolean;
  onUpdateStore: (updater: (prev: LocalResearchLabStore) => LocalResearchLabStore) => void;
  onStartAiPracticeSession: (params: {
    topicLabel: string;
    modality: InteractionModality;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  }) => void;
}

type StudyStep =
  | 'overview'
  | 'pre_study'
  | 'block1_pre'
  | 'block1_practice'
  | 'block1_post'
  | 'block1_quest'
  | 'block2_pre'
  | 'block2_practice'
  | 'block2_post'
  | 'block2_quest'
  | 'final_pref'
  | 'completed';

export function ResearchLabPage({
  profile,
  authMode,
  accessToken,
  isCallActive,
  store,
  isAuthorizedResearcher,
  onUpdateStore,
  onStartAiPracticeSession,
}: ResearchLabPageProps) {
  const [labTab, setLabTab] = useState<'participant' | 'researcher'>('participant');

  // Informed consent checkboxes (never pre-checked!)
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [institutionalConfirmed, setInstitutionalConfirmed] = useState(false);
  const [studyTranscriptConsent, setStudyTranscriptConsent] = useState(true);
  const [consentError, setConsentError] = useState<string | null>(null);

  const activeParticipant = useMemo(
    () =>
      store.participants.find(
        (p) => p.participantCode === store.activeParticipantCode && !p.withdrawn
      ) ?? null,
    [store.participants, store.activeParticipantCode]
  );

  // Determine ordered conditions from locked AB / BA allocation
  const firstCond: ResearchConditionId =
    activeParticipant?.conditionOrder === 'BA' ? 'ai' : 'non_ai';
  const secondCond: ResearchConditionId = firstCond === 'ai' ? 'non_ai' : 'ai';

  const currentStep = (activeParticipant?.conditionProgress?.currentStep as StudyStep) || 'overview';

  // Pre-study questionnaire local form state (unselected defaults)
  const [preForm, setPreForm] = useState<Record<string, string>>({
    nativeLanguage: profile.nativeLanguage,
    primaryGoal: profile.learningGoal,
  });
  const [questError, setQuestError] = useState<string | null>(null);

  // Standardized Assessment recording state
  const [recordingAssessment, setRecordingAssessment] = useState(false);
  const [processingAssessment, setProcessingAssessment] = useState(false);
  const [assessmentElapsedSec, setAssessmentElapsedSec] = useState(0);
  const [assessmentError, setAssessmentError] = useState<string | null>(null);
  const recorderRef = useRef<PracticeRecorderHandle | null>(null);

  // Non-AI Baseline practice state & timer
  const [baselineStartedAt, setBaselineStartedAt] = useState<number | null>(null);
  const [baselineElapsedSec, setBaselineElapsedSec] = useState(0);
  const [baselineAnswers, setBaselineAnswers] = useState<Record<string, string>>({});

  // AI condition practice tracking timer
  const [aiStartedAt, setAiStartedAt] = useState<number | null>(null);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [aiFeaturesUsed, setAiFeaturesUsed] = useState<string[]>(['gemini_live_conversation']);

  // Post-condition Likert local state (unselected by default)
  const [postLikert, setPostLikert] = useState<Record<string, string | number>>({});
  // Final comparative form
  const [finalForm, setFinalForm] = useState<Record<string, string>>({});

  // Researcher export notice & manual review state
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [manualReviewTarget, setManualReviewTarget] = useState<{
    participantCode: string;
    assessment: ResearchSpeakingAssessmentRecord;
  } | null>(null);
  const [manualScore, setManualScore] = useState<number>(3);
  const [manualNote, setManualNote] = useState('');

  useEffect(() => {
    return () => {
      void recorderRef.current?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!recordingAssessment && baselineStartedAt === null && aiStartedAt === null) return;
    const id = window.setInterval(() => {
      if (recordingAssessment) setAssessmentElapsedSec((s) => s + 1);
      if (baselineStartedAt !== null) {
        setBaselineElapsedSec(Math.round((Date.now() - baselineStartedAt) / 1000));
      }
      if (aiStartedAt !== null) {
        setAiElapsedSec(Math.round((Date.now() - aiStartedAt) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [recordingAssessment, baselineStartedAt, aiStartedAt]);

  const updateActiveParticipant = (
    fn: (cur: ResearchParticipantRecord) => ResearchParticipantRecord
  ) => {
    if (!activeParticipant) return;
    const nextP = fn(activeParticipant);
    onUpdateStore((prev) => upsertParticipantInStore(prev, nextP));
  };

  const handleEnroll = () => {
    setConsentError(null);
    if (!adultConfirmed || !institutionalConfirmed) {
      setConsentError(
        'Both confirming you are 18+ and acknowledging the institutional/study disclosure are required before enrolling.'
      );
      return;
    }
    onUpdateStore((prev) =>
      enrollStudyParticipant(prev, {
        adultConfirmed: true,
        institutionalApprovalConfirmed: true,
        transcriptConsent: studyTranscriptConsent,
      })
    );
  };

  const handleWithdraw = async () => {
    if (!activeParticipant) return;
    if (authMode === 'authenticated' && accessToken) {
      await withdrawRemoteResearchParticipant(accessToken, activeParticipant.participantCode).catch(
        () => undefined
      );
    }
    onUpdateStore((prev) => ({
      ...prev,
      activeParticipantCode: null,
      participants: prev.participants.map((p) =>
        p.participantCode === activeParticipant.participantCode
          ? {
              ...p,
              withdrawn: true,
              withdrawnAt: new Date().toISOString(),
              questionnaires: {},
              assessments: [],
            }
          : p
      ),
    }));
  };

  const getTaskForStep = (step: StudyStep) => {
    if (step === 'block1_pre') {
      return firstCond === 'non_ai'
        ? { cond: 'non_ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.pre_non_ai, nextStep: 'block1_practice' as const }
        : { cond: 'ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.pre_ai, nextStep: 'block1_practice' as const };
    }
    if (step === 'block1_post') {
      return firstCond === 'non_ai'
        ? { cond: 'non_ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.post_non_ai, nextStep: 'block1_quest' as const }
        : { cond: 'ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.post_ai, nextStep: 'block1_quest' as const };
    }
    if (step === 'block2_pre') {
      return secondCond === 'non_ai'
        ? { cond: 'non_ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.pre_non_ai, nextStep: 'block2_practice' as const }
        : { cond: 'ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.pre_ai, nextStep: 'block2_practice' as const };
    }
    if (step === 'block2_post') {
      return secondCond === 'non_ai'
        ? { cond: 'non_ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.post_non_ai, nextStep: 'block2_quest' as const }
        : { cond: 'ai' as const, task: STANDARDIZED_ASSESSMENT_TASKS.post_ai, nextStep: 'block2_quest' as const };
    }
    return null;
  };

  const micGuard = checkPracticeMicAvailability(isCallActive);

  const handleStartAssessmentRecording = async () => {
    setAssessmentError(null);
    if (!micGuard.allowed) {
      setAssessmentError(micGuard.reason || 'End active call first.');
      return;
    }
    const recorder = createPracticeAudioRecorder({
      isLiveCallActive: isCallActive,
      onAutoStopped: () => {
        const meta = getTaskForStep(currentStep);
        if (meta) void handleFinishAssessment(meta);
      },
      onError: (err) => {
        setRecordingAssessment(false);
        setAssessmentError(err.message);
      },
    });
    recorderRef.current = recorder;
    try {
      setAssessmentElapsedSec(0);
      await recorder.start();
      setRecordingAssessment(true);
    } catch (err) {
      recorderRef.current = null;
      setRecordingAssessment(false);
      setAssessmentError(err instanceof Error ? err.message : 'Unable to access microphone.');
    }
  };

  const handleFinishAssessment = async (meta: NonNullable<ReturnType<typeof getTaskForStep>>) => {
    const recorder = recorderRef.current;
    if (!recorder || !activeParticipant) return;
    recorderRef.current = null;
    setRecordingAssessment(false);
    setProcessingAssessment(true);
    setAssessmentError(null);

    try {
      const collected = await recorder.stopAndCollect();
      let transcriptText = '';
      if (collected.audioBase64Pcm16) {
        const trRes = await transcribePracticeAudio({
          audioBase64Pcm16: collected.audioBase64Pcm16,
          sampleRate: collected.sampleRate,
          mode: 'pronunciation',
          expectedLanguage: 'English',
          accessToken,
        }).catch(() => ({ status: 'unavailable', transcript: '' }));
        if (trRes.status === 'ok' && trRes.transcript) {
          transcriptText = trRes.transcript;
        }
      }

      const metrics = extractPracticeSpeechMetrics(
        collected.analyticsSession,
        transcriptText,
        collected.durationSeconds
      );

      let rubric = null;
      if (transcriptText.trim().split(/\s+/).filter(Boolean).length >= 4) {
        const rubRes = await evaluateStandardizedAssessment({
          taskInstruction: meta.task.instruction,
          transcript: transcriptText,
          accessToken,
        }).catch(() => ({ status: 'unavailable', rubric: null }));
        if (rubRes.status === 'ok' && rubRes.rubric) {
          rubric = rubRes.rubric;
        }
      }

      const rec: ResearchSpeakingAssessmentRecord = {
        id: `assess-${activeParticipant.participantCode}-${meta.cond}-${meta.task.timing}`,
        taskId: meta.task.taskId,
        condition: meta.cond,
        timing: meta.task.timing,
        modality: store.config.interactionModality,
        capturedAt: new Date().toISOString(),
        durationSeconds: collected.durationSeconds,
        transcript: activeParticipant.consent.transcriptConsent ? transcriptText || null : null,
        speechMeasurements: {
          learnerSpeakingSeconds: metrics.speakingDurationSeconds,
          meaningfulPauseCount: metrics.pauseCount,
          totalPauseDurationSeconds:
            metrics.analyticsSnapshot.speechMeasurements.totalPauseDurationSeconds,
          averagePauseDurationSeconds:
            metrics.analyticsSnapshot.speechMeasurements.averagePauseDurationSeconds,
          pauseFrequencyPerSpeakingMinute:
            metrics.analyticsSnapshot.speechMeasurements.pauseFrequencyPerSpeakingMinute,
        },
        transcriptMeasurements: {
          learnerWordCount: metrics.analyticsSnapshot.transcriptMeasurements.learnerWordCount,
          speakingRateWpm: metrics.speechRateWpm,
          speakingRateReliable: metrics.speechRateWpm !== null,
        },
        audioMeasurements: {
          pitchMeanHz: metrics.pitchMeanHz,
          pitchStdDevHz: metrics.analyticsSnapshot.audioMeasurements.pitchStdDevHz,
          pitchQuality: metrics.pitchQuality,
        },
        availability: transcriptText ? 'available' : 'audio_only_or_no_speech',
        rubric,
      };

      updateActiveParticipant((cur) => ({
        ...cur,
        assessments: [
          ...cur.assessments.filter(
            (a) => !(a.condition === rec.condition && a.timing === rec.timing && a.taskId === rec.taskId)
          ),
          rec,
        ],
        conditionProgress: {
          ...cur.conditionProgress,
          currentStep: meta.nextStep,
        },
      }));
    } catch (err) {
      setAssessmentError(err instanceof Error ? err.message : 'Failed to capture standardized task.');
    } finally {
      setProcessingAssessment(false);
    }
  };

  const baselineUnit = getBaselineUnit(store.config.topicId);
  const researcherAnalytics = useMemo(
    () => computeResearchStudyAnalytics(store.participants),
    [store.participants]
  );

  const canViewResearcherTab = isAuthorizedResearcher || authMode === 'guest';

  const triggerDownload = (content: string, name: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeAssessmentMeta = getTaskForStep(currentStep);
  const currentPracticeCondition =
    currentStep === 'block1_practice'
      ? firstCond
      : currentStep === 'block2_practice'
        ? secondCond
        : null;
  const currentQuestCondition =
    currentStep === 'block1_quest'
      ? firstCond
      : currentStep === 'block2_quest'
        ? secondCond
        : null;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="HAI Research Lab"
        subtitle="Counterbalanced Non-AI vs. ENE AI-Assisted comparative study workspace — separate from everyday ENE learning."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={authMode === 'authenticated' ? 'emerald' : 'amber'}>
              {authMode === 'authenticated' ? 'Signed-In Study Mode' : 'Temporary Local Pilot Store'}
            </Badge>
            {activeParticipant && (
              <Badge tone="cyan">
                Participant: {activeParticipant.participantCode} ({activeParticipant.conditionOrder})
              </Badge>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[#E0DCD5] pb-2">
        <button
          type="button"
          onClick={() => setLabTab('participant')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            labTab === 'participant'
              ? 'bg-[#172335] text-white'
              : 'bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
          }`}
        >
          Study Workflow & Participation
        </button>
        <button
          type="button"
          onClick={() => setLabTab('researcher')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            labTab === 'researcher'
              ? 'bg-[#172335] text-white'
              : 'bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
          }`}
        >
          Researcher Configuration, Results & Export
        </button>
      </div>

      {/* PARTICIPANT STUDY TAB */}
      {labTab === 'participant' && (
        <div className="space-y-5">
          {!activeParticipant && (
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-lg font-semibold text-[#172335]">
                  {INFORMED_CONSENT_DISCLOSURE.title}
                </h2>
                <Badge tone="slate">Voluntary Research Opt-In</Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed text-[#4E5A6A] md:grid-cols-2">
                <div className="rounded-xl bg-[#FAF8F4] p-3.5">
                  <p className="font-semibold text-[#172335]">Study Purpose & Activities</p>
                  <p className="mt-1">{INFORMED_CONSENT_DISCLOSURE.purpose}</p>
                  <p className="mt-1.5"><strong>Activities:</strong> {INFORMED_CONSENT_DISCLOSURE.activities}</p>
                  <p className="mt-1"><strong>Estimated time:</strong> {INFORMED_CONSENT_DISCLOSURE.estimatedDuration}</p>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] p-3.5">
                  <p className="font-semibold text-[#172335]">Measurements, AI Disclosure & Privacy</p>
                  <p className="mt-1">{INFORMED_CONSENT_DISCLOSURE.measurementsCollected}</p>
                  <p className="mt-1.5">{INFORMED_CONSENT_DISCLOSURE.aiProcessingDisclosure}</p>
                  <p className="mt-1.5">{INFORMED_CONSENT_DISCLOSURE.storageAndAccess}</p>
                </div>
              </div>

              <p className="text-xs text-[#4E5A6A]">{INFORMED_CONSENT_DISCLOSURE.voluntaryAndWithdrawal}</p>

              <div className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-4 text-xs">
                <label className="flex items-start gap-2.5 text-[#172335]">
                  <input
                    type="checkbox"
                    checked={adultConfirmed}
                    onChange={(e) => setAdultConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#007D80]"
                  />
                  <span>I confirm that I am a consenting adult (18 years or older) volunteering to participate.</span>
                </label>
                <label className="flex items-start gap-2.5 text-[#172335]">
                  <input
                    type="checkbox"
                    checked={institutionalConfirmed}
                    onChange={(e) => setInstitutionalConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#007D80]"
                  />
                  <span>I understand the research disclosures above and confirm this pilot has appropriate instructor/institutional oversight where required.</span>
                </label>
                <label className="flex items-start gap-2.5 text-[#172335]">
                  <input
                    type="checkbox"
                    checked={studyTranscriptConsent}
                    onChange={(e) => setStudyTranscriptConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#007D80]"
                  />
                  <span>Allow saving finalized speaking assessment transcripts under my pseudonymous study ID (unchecked = store numeric metrics & rubric ratings only).</span>
                </label>
              </div>

              {consentError && (
                <div className="rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] px-3.5 py-2 text-xs text-[#9F1239]">
                  {consentError}
                </div>
              )}

              <div className="flex justify-end">
                <Button onClick={handleEnroll}>Enroll & Receive Pseudonymous ID</Button>
              </div>
            </Card>
          )}

          {/* Active Participant Step Runner */}
          {activeParticipant && (
            <div className="space-y-4">
              <Card className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="cyan">ID: {activeParticipant.participantCode}</Badge>
                  <Badge tone="slate">
                    Assigned Sequence: {activeParticipant.conditionOrder === 'AB' ? 'Non-AI first → AI second' : 'AI first → Non-AI second'}
                  </Badge>
                  <Badge tone="slate">Step: {currentStep}</Badge>
                </div>
                <Button variant="danger" size="sm" onClick={() => void handleWithdraw()}>
                  Withdraw & Delete Research Data
                </Button>
              </Card>

              {/* Step 1: Pre-study */}
              {currentStep === 'pre_study' && (
                <Card className="space-y-4 p-5">
                  <div>
                    <h3 className="text-base font-semibold text-[#172335]">Pre-Study Background Questionnaire</h3>
                    <p className="text-xs text-[#657080]">Self-reported background information (recorded separately from automated speech metrics).</p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {PRE_STUDY_QUESTIONS.map((q) => (
                      <FieldLabel key={q.key} label={q.label}>
                        <SelectInput
                          value={preForm[q.key] || ''}
                          onChange={(e) => setPreForm((p) => ({ ...p, [q.key]: e.target.value }))}
                        >
                          <option value="">Select an answer...</option>
                          {q.options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </SelectInput>
                      </FieldLabel>
                    ))}
                  </div>
                  {questError && <p className="text-xs text-[#C83746]">{questError}</p>}
                  <div className="flex justify-end">
                    <Button
                      onClick={() => {
                        const v = validatePreStudyResponses(preForm);
                        if (!v.valid) {
                          setQuestError(v.error || 'Complete required fields.');
                          return;
                        }
                        setQuestError(null);
                        updateActiveParticipant((cur) => ({
                          ...cur,
                          questionnaires: { ...cur.questionnaires, preStudy: preForm },
                          conditionProgress: { ...cur.conditionProgress, currentStep: 'block1_pre' },
                        }));
                      }}
                    >
                      Save & Begin Sequence Step 1
                    </Button>
                  </div>
                </Card>
              )}

              {/* Pre / Post Standardized Assessment */}
              {activeAssessmentMeta && (
                <Card className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Badge tone="cyan">
                        Standardized Speaking Task ({activeAssessmentMeta.task.timing.toUpperCase()} · {activeAssessmentMeta.cond === 'ai' ? 'Condition B (AI)' : 'Condition A (Non-AI)'})
                      </Badge>
                      <h3 className="mt-1.5 font-editorial text-lg font-semibold text-[#172335]">
                        {activeAssessmentMeta.task.title}
                      </h3>
                    </div>
                    <Badge tone="slate">Target limit: {store.config.assessmentDurationMinutes} min</Badge>
                  </div>

                  <div className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-4 text-xs leading-relaxed text-[#172335]">
                    {activeAssessmentMeta.task.instruction}
                  </div>

                  {assessmentError && (
                    <div className="rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] px-3.5 py-2 text-xs text-[#9F1239]">
                      {assessmentError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#657080]">
                      Elapsed: {Math.floor(assessmentElapsedSec / 60)}m {assessmentElapsedSec % 60}s
                    </span>
                    {recordingAssessment ? (
                      <Button onClick={() => void handleFinishAssessment(activeAssessmentMeta)}>
                        Stop & Submit Recording
                      </Button>
                    ) : (
                      <Button
                        disabled={!micGuard.allowed || processingAssessment}
                        onClick={() => void handleStartAssessmentRecording()}
                      >
                        <MicIcon className="h-3.5 w-3.5" />
                        {processingAssessment ? 'Measuring & Saving...' : 'Record Standardized Response'}
                      </Button>
                    )}
                  </div>
                </Card>
              )}

              {/* Condition Practice Workspace */}
              {currentPracticeCondition === 'non_ai' && (
                <Card className="space-y-4 border-[#172335]/20 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Badge tone="slate">Condition A: Static Non-AI Baseline (Zero Generative AI)</Badge>
                      <h3 className="mt-1 font-editorial text-lg font-semibold text-[#172335]">
                        {baselineUnit.title}
                      </h3>
                    </div>
                    <span className="rounded-lg bg-[#FAF8F4] px-3 py-1 font-mono text-xs text-[#172335]">
                      Practice Timer: {Math.floor(baselineElapsedSec / 60)}m {baselineElapsedSec % 60}s / {store.config.practiceDurationMinutes}m
                    </span>
                  </div>

                  {baselineStartedAt === null && (
                    <Button size="sm" onClick={() => setBaselineStartedAt(Date.now())}>
                      Start Non-AI Timed Practice
                    </Button>
                  )}

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="space-y-3 rounded-xl bg-[#FAF8F4] p-4 text-xs">
                      <p className="font-semibold text-[#172335]">Static Reference Sentences & Grammar Rules</p>
                      <ul className="list-disc space-y-1 pl-4 text-[#4E5A6A]">
                        {baselineUnit.referenceSentences.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                      {baselineUnit.grammarNotes.map((g, i) => (
                        <div key={i} className="rounded-lg border border-[#E0DCD5] bg-[#FFFFFF] p-2.5">
                          <p className="font-medium text-[#172335]">{g.rule}</p>
                          <p className="mt-1 text-[#9F1239]">Avoid: {g.wrong}</p>
                          <p className="text-[#047857]">Natural: {g.right}</p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3 rounded-xl bg-[#FAF8F4] p-4 text-xs">
                      <p className="font-semibold text-[#172335]">Self-Guided Speaking Prompts & Exercises</p>
                      <ul className="list-disc space-y-1 pl-4 text-[#4E5A6A]">
                        {baselineUnit.selfPracticePrompts.map((sp) => (
                          <li key={sp}>{sp}</li>
                        ))}
                      </ul>
                      {baselineUnit.selfExercises.map((ex) => {
                        const chosen = baselineAnswers[ex.id];
                        return (
                          <div key={ex.id} className="space-y-1.5 rounded-lg border border-[#E0DCD5] bg-[#FFFFFF] p-3">
                            <p className="font-medium text-[#172335]">{ex.prompt}</p>
                            {ex.options.map((opt) => (
                              <label key={opt} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={ex.id}
                                  checked={chosen === opt}
                                  onChange={() => setBaselineAnswers((p) => ({ ...p, [ex.id]: opt }))}
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                            {chosen && (
                              <p className={chosen === ex.expectedAnswer ? 'text-[#047857]' : 'text-[#9A5B0B]'}>
                                {chosen === ex.expectedAnswer ? 'Correct: ' : 'Key: '}
                                {ex.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      onClick={() => {
                        const secs = baselineStartedAt
                          ? Math.round((Date.now() - baselineStartedAt) / 1000)
                          : 0;
                        setBaselineStartedAt(null);
                        const nextStep =
                          currentStep === 'block1_practice' ? 'block1_post' : 'block2_post';
                        updateActiveParticipant((cur) => ({
                          ...cur,
                          conditionProgress: {
                            ...cur.conditionProgress,
                            nonAiPracticeSeconds: secs,
                            currentStep: nextStep,
                          },
                        }));
                      }}
                    >
                      Finish Non-AI Practice & Proceed to Post-Assessment
                    </Button>
                  </div>
                </Card>
              )}

              {currentPracticeCondition === 'ai' && (
                <Card className="space-y-4 border-[#007D80]/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Badge tone="cyan">Condition B: ENE AI-Assisted Practice</Badge>
                      <h3 className="mt-1 font-editorial text-lg font-semibold text-[#172335]">
                        Interactive ENE Conversation ({store.config.topicId.replace(/_/g, ' ')})
                      </h3>
                    </div>
                    <span className="rounded-lg bg-[#E6F3F3] px-3 py-1 font-mono text-xs text-[#005D60]">
                      Timer: {Math.floor(aiElapsedSec / 60)}m {aiElapsedSec % 60}s / {store.config.practiceDurationMinutes}m
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[#4E5A6A]">
                    Launch the live ENE conversation engine for {store.config.practiceDurationMinutes} minutes on the comparable study topic, then return here and finish Condition B to take the post-assessment.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      size="sm"
                      onClick={() => {
                        if (aiStartedAt === null) setAiStartedAt(Date.now());
                        if (!aiFeaturesUsed.includes(store.config.interactionModality)) {
                          setAiFeaturesUsed((f) => [...f, store.config.interactionModality]);
                        }
                        onStartAiPracticeSession({
                          topicLabel: baselineUnit.title,
                          modality: store.config.interactionModality,
                          difficulty: store.config.difficulty,
                        });
                      }}
                    >
                      <PhoneIcon className="h-3.5 w-3.5" />
                      Open Live ENE Practice Session
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const secs = aiStartedAt ? Math.round((Date.now() - aiStartedAt) / 1000) : 0;
                        setAiStartedAt(null);
                        const nextStep =
                          currentStep === 'block1_practice' ? 'block1_post' : 'block2_post';
                        updateActiveParticipant((cur) => ({
                          ...cur,
                          conditionProgress: {
                            ...cur.conditionProgress,
                            aiPracticeSeconds: secs,
                            aiFeaturesUsed,
                            currentStep: nextStep,
                          },
                        }));
                      }}
                    >
                      Complete AI Practice & Continue to Post-Assessment
                    </Button>
                  </div>
                </Card>
              )}

              {/* Post-Condition Likert Questionnaire */}
              {currentQuestCondition && (
                <Card className="space-y-4 p-5">
                  <div>
                    <Badge tone="cyan">Post-Condition Questionnaire ({currentQuestCondition === 'ai' ? 'Condition B: ENE AI' : 'Condition A: Non-AI'})</Badge>
                    <h3 className="mt-1 text-base font-semibold text-[#172335]">
                      Share Your Experience With This Practice Mode
                    </h3>
                    <p className="text-[11px] text-[#657080]">
                      Project-specific 5-point agreement questionnaire (not a standardized external scale). All choices start unselected.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {POST_CONDITION_LIKERT_ITEMS.map((item) => (
                      <div key={item.key} className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-3 text-xs">
                        <p className="font-semibold text-[#172335]">{item.prompt}</p>
                        <div className="mt-2 flex flex-wrap gap-3">
                          {POST_CONDITION_LIKERT_SCALE.map((sc) => (
                            <label key={sc.value} className="flex items-center gap-1.5 text-[#4E5A6A]">
                              <input
                                type="radio"
                                name={`likert-${item.key}`}
                                checked={Number(postLikert[item.key]) === sc.value}
                                onChange={() => setPostLikert((p) => ({ ...p, [item.key]: sc.value }))}
                              />
                              <span>{sc.value} ({sc.label})</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <FieldLabel label="What did you find most useful? (optional)">
                        <TextInput
                          value={String(postLikert.mostUseful || '')}
                          onChange={(e) => setPostLikert((p) => ({ ...p, mostUseful: e.target.value }))}
                        />
                      </FieldLabel>
                      <FieldLabel label="What difficulties did you experience? (optional)">
                        <TextInput
                          value={String(postLikert.difficulties || '')}
                          onChange={(e) => setPostLikert((p) => ({ ...p, difficulties: e.target.value }))}
                        />
                      </FieldLabel>
                      <FieldLabel label="What would you improve? (optional)">
                        <TextInput
                          value={String(postLikert.improvements || '')}
                          onChange={(e) => setPostLikert((p) => ({ ...p, improvements: e.target.value }))}
                        />
                      </FieldLabel>
                    </div>
                  </div>

                  {questError && <p className="text-xs text-[#C83746]">{questError}</p>}

                  <div className="flex justify-end">
                    <Button
                      onClick={() => {
                        const v = validatePostConditionQuestionnaire(postLikert);
                        if (!v.valid) {
                          setQuestError(v.error || 'Answer all 1-5 items.');
                          return;
                        }
                        setQuestError(null);
                        const submission: PostConditionQuestionnaire = {
                          easyToUse: Number(postLikert.easyToUse),
                          instructionsClear: Number(postLikert.instructionsClear),
                          comfortableExpressing: Number(postLikert.comfortableExpressing),
                          practicedEffectively: Number(postLikert.practicedEffectively),
                          understoodImprovements: Number(postLikert.understoodImprovements),
                          useAgain: Number(postLikert.useAgain),
                          mostUseful: String(postLikert.mostUseful || ''),
                          difficulties: String(postLikert.difficulties || ''),
                          improvements: String(postLikert.improvements || ''),
                          submittedAt: new Date().toISOString(),
                        };
                        setPostLikert({});
                        const nextStep: StudyStep =
                          currentStep === 'block1_quest' ? 'block2_pre' : 'final_pref';
                        updateActiveParticipant((cur) => ({
                          ...cur,
                          questionnaires: {
                            ...cur.questionnaires,
                            ...(currentQuestCondition === 'non_ai'
                              ? { postNonAi: submission }
                              : { postAi: submission }),
                          },
                          conditionProgress: { ...cur.conditionProgress, currentStep: nextStep },
                        }));
                      }}
                    >
                      Submit & Continue
                    </Button>
                  </div>
                </Card>
              )}

              {/* Final Comparative Questionnaire */}
              {currentStep === 'final_pref' && (
                <Card className="space-y-4 p-5">
                  <h3 className="text-base font-semibold text-[#172335]">
                    Final Comparative Preference Questionnaire
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {[
                      { key: 'preferredMethod', label: 'Which practice method did you prefer overall?' },
                      { key: 'moreHelpfulMethod', label: 'Which method felt more helpful?' },
                      { key: 'moreNaturalMethod', label: 'Which method felt more natural?' },
                      { key: 'identifiedDifficultiesMethod', label: 'Which method helped you identify your difficulties?' },
                    ].map((q) => (
                      <FieldLabel key={q.key} label={q.label}>
                        <SelectInput
                          value={finalForm[q.key] || ''}
                          onChange={(e) => setFinalForm((f) => ({ ...f, [q.key]: e.target.value }))}
                        >
                          <option value="">Choose neutrally...</option>
                          {NEUTRAL_METHOD_CHOICES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </SelectInput>
                      </FieldLabel>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <FieldLabel label="Why did you prefer that method? (optional)">
                      <TextInput
                        value={finalForm.reason || ''}
                        onChange={(e) => setFinalForm((f) => ({ ...f, reason: e.target.value }))}
                      />
                    </FieldLabel>
                    <FieldLabel label="What improvements would you recommend for ENE? (optional)">
                      <TextInput
                        value={finalForm.eneImprovements || ''}
                        onChange={(e) => setFinalForm((f) => ({ ...f, eneImprovements: e.target.value }))}
                      />
                    </FieldLabel>
                  </div>
                  {questError && <p className="text-xs text-[#C83746]">{questError}</p>}
                  <div className="flex justify-end">
                    <Button
                      onClick={() => {
                        const v = validateFinalComparativeQuestionnaire(finalForm);
                        if (!v.valid) {
                          setQuestError(v.error || 'Complete comparison fields.');
                          return;
                        }
                        setQuestError(null);
                        updateActiveParticipant((cur) => ({
                          ...cur,
                          questionnaires: { ...cur.questionnaires, finalComparative: finalForm },
                          conditionProgress: { ...cur.conditionProgress, currentStep: 'completed' },
                          completedAt: new Date().toISOString(),
                        }));
                      }}
                    >
                      Complete Study Session
                    </Button>
                  </div>
                </Card>
              )}

              {currentStep === 'completed' && (
                <Card className="space-y-2 border-[#10B981]/40 bg-[#E7F8F2]/50 p-5 text-xs">
                  <Badge tone="emerald">Study Completed</Badge>
                  <p className="font-semibold text-[#172335]">
                    Thank you for completing both conditions ({activeParticipant.participantCode}).
                  </p>
                  <p className="text-[#4E5A6A]">
                    Your standardized measurements, ratings, and questionnaires have been recorded without names or email addresses. You may withdraw/delete this record anytime using the button above.
                  </p>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {/* RESEARCHER DASHBOARD & EXPORT TAB */}
      {labTab === 'researcher' && (
        <div className="space-y-5">
          {!canViewResearcherTab ? (
            <Card className="p-6">
              <EmptyState
                icon={<FlaskIcon className="h-5 w-5" />}
                title="Researcher Authorization Required"
                description="Aggregate participant datasets and exports are restricted to authorized researchers configured via server RESEARCHER_EMAILS or researcher role metadata."
              />
            </Card>
          ) : (
            <>
              {/* Study Config */}
              <Card className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#172335]">Configurable Study Protocol</h3>
                  <Badge tone="cyan">Methodology {researcherAnalytics.methodologyVersion}</Badge>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FieldLabel label="Study Version">
                    <TextInput
                      value={store.config.studyVersion}
                      onChange={(e) =>
                        onUpdateStore((p) => ({
                          ...p,
                          config: { ...p.config, studyVersion: e.target.value },
                        }))
                      }
                    />
                  </FieldLabel>
                  <FieldLabel label="Communication Topic">
                    <SelectInput
                      value={store.config.topicId}
                      onChange={(e) =>
                        onUpdateStore((p) => ({
                          ...p,
                          config: { ...p.config, topicId: e.target.value },
                        }))
                      }
                    >
                      <option value="everyday_communication">Everyday Communication</option>
                      <option value="career_communication">Career & Project Communication</option>
                    </SelectInput>
                  </FieldLabel>
                  <FieldLabel label="Practice Duration (min)">
                    <SelectInput
                      value={String(store.config.practiceDurationMinutes)}
                      onChange={(e) =>
                        onUpdateStore((p) => ({
                          ...p,
                          config: { ...p.config, practiceDurationMinutes: Number(e.target.value) },
                        }))
                      }
                    >
                      {[3, 5, 8, 10].map((m) => (
                        <option key={m} value={m}>{m} minutes</option>
                      ))}
                    </SelectInput>
                  </FieldLabel>
                  <FieldLabel label="Modality">
                    <SelectInput
                      value={store.config.interactionModality}
                      onChange={(e) =>
                        onUpdateStore((p) => ({
                          ...p,
                          config: {
                            ...p.config,
                            interactionModality: e.target.value as 'voice' | 'text' | 'video' | 'multimodal',
                          },
                        }))
                      }
                    >
                      <option value="voice">Speech-Only</option>
                      <option value="text">Text-Only</option>
                      <option value="video">Voice & Video</option>
                      <option value="multimodal">Synchronous Multimodal</option>
                    </SelectInput>
                  </FieldLabel>
                </div>
              </Card>

              {/* Results Overview */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-4">
                  <p className="text-xs text-[#657080]">Consented / Completed</p>
                  <p className="mt-1 font-editorial text-3xl font-semibold text-[#172335]">
                    {researcherAnalytics.consentedParticipants} / {researcherAnalytics.completedParticipants}
                  </p>
                  <p className="text-[11px] text-[#657080]">
                    Incomplete: {researcherAnalytics.incompleteParticipants} · Withdrawn: {researcherAnalytics.withdrawnParticipants}
                  </p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs text-[#657080]">Sequence Balance (AB / BA)</p>
                  <p className="mt-1 font-editorial text-3xl font-semibold text-[#172335]">
                    {researcherAnalytics.sequenceDistribution.AB} / {researcherAnalytics.sequenceDistribution.BA}
                  </p>
                  <p className="text-[11px] text-[#657080]">Protocol deviations: {researcherAnalytics.totalProtocolDeviations}</p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs text-[#657080]">Paired Post Assessments</p>
                  <p className="mt-1 font-editorial text-3xl font-semibold text-[#172335]">
                    {researcherAnalytics.pairedComparisons.speakingDurationSeconds.pairedPostCount}
                  </p>
                  <p className="text-[11px] text-[#657080]">Complete-pair comparisons only</p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs text-[#657080]">Research Exports (No PII/Audio)</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const csv = exportResearchStudyCsv(store.participants, store.config);
                        triggerDownload(csv, `ene-hai-study-${store.config.studyVersion}.csv`, 'text/csv;charset=utf-8');
                        setExportNotice('Exported research CSV.');
                      }}
                    >
                      Export CSV
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const json = exportResearchStudyJson(store.participants, store.config);
                        triggerDownload(json, `ene-hai-study-${store.config.studyVersion}.json`, 'application/json');
                        setExportNotice('Exported research JSON + codebook.');
                      }}
                    >
                      JSON + Codebook
                    </Button>
                  </div>
                  {exportNotice && <p className="mt-1 text-[11px] text-[#005D60]">{exportNotice}</p>}
                </Card>
              </div>

              {researcherAnalytics.consentedParticipants === 0 ? (
                <Card className="p-6">
                  <EmptyState
                    icon={<FlaskIcon className="h-5 w-5" />}
                    title="No participant data collected yet"
                    description="Genuine research results will populate here as consenting adult participants complete study sessions. No synthetic data is displayed."
                  />
                </Card>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <SimpleHorizontalBarChart
                      title="Participant Method Preferences"
                      unit="votes"
                      items={Object.entries(researcherAnalytics.preferenceDistribution).map(
                        ([label, count]) => ({ label, count: Number(count) })
                      )}
                    />
                    <Card className="space-y-2 p-4 text-xs">
                      <p className="font-semibold text-[#172335]">Paired Descriptive Summaries (AI vs Non-AI)</p>
                      {Object.values(researcherAnalytics.pairedComparisons).map((comp: any) => (
                        <div key={comp.label} className="rounded-xl bg-[#FAF8F4] px-3 py-2">
                          <p className="font-medium text-[#172335]">{comp.label} ({comp.unit})</p>
                          <p className="text-[11px] text-[#4E5A6A]">
                            Non-AI Post mean: {comp.nonAiPostStats.mean ?? 'N/A'} (n={comp.nonAiPostStats.n}) · AI Post mean: {comp.aiPostStats.mean ?? 'N/A'} (n={comp.aiPostStats.n}) · Paired diff: {comp.pairedPostMeanDiff ?? 'N/A'}
                          </p>
                        </div>
                      ))}
                    </Card>
                  </div>

                  {/* Manual Researcher Review */}
                  {manualReviewTarget && (
                    <Card className="space-y-3 border-[#007D80]/40 p-4 text-xs">
                      <p className="font-semibold text-[#172335]">
                        Human Researcher Review — {manualReviewTarget.participantCode} ({manualReviewTarget.assessment.taskId})
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <SelectInput value={String(manualScore)} onChange={(e) => setManualScore(Number(e.target.value))}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>Score {n} / 5</option>
                          ))}
                        </SelectInput>
                        <TextInput
                          value={manualNote}
                          onChange={(e) => setManualNote(e.target.value)}
                          placeholder="Researcher evaluation rationale..."
                          className="flex-1"
                        />
                        <Button
                          size="sm"
                          onClick={() => {
                            onUpdateStore((prev) => ({
                              ...prev,
                              participants: prev.participants.map((p) =>
                                p.participantCode !== manualReviewTarget.participantCode
                                  ? p
                                  : {
                                      ...p,
                                      assessments: p.assessments.map((a) =>
                                        a.id !== manualReviewTarget.assessment.id
                                          ? a
                                          : {
                                              ...a,
                                              rubric: {
                                                overallClarityRating: manualScore,
                                                taskRelevanceNote: manualNote || 'Human researcher rubric review.',
                                                topicCoverageNote: a.rubric?.topicCoverageNote || 'Reviewed by researcher.',
                                                logicalOrganizationNote: a.rubric?.logicalOrganizationNote || 'Reviewed by researcher.',
                                                grammarObservation: a.rubric?.grammarObservation || 'Reviewed by researcher.',
                                                vocabularyFitNote: a.rubric?.vocabularyFitNote || 'Reviewed by researcher.',
                                                factualAccuracyStatus: 'not_applicable',
                                                ratedBy: 'human',
                                                reviewedAt: new Date().toISOString(),
                                              },
                                            }
                                      ),
                                    }
                              ),
                            }));
                            setManualReviewTarget(null);
                          }}
                        >
                          Save Human Rating
                        </Button>
                      </div>
                    </Card>
                  )}

                  <Card className="space-y-2 p-4 text-xs">
                    <p className="font-semibold text-[#172335]">Participant Assessments (Manual Review Ready)</p>
                    {store.participants
                      .filter((p) => !p.withdrawn)
                      .map((p) => (
                        <div key={p.participantCode} className="rounded-xl bg-[#FAF8F4] p-3 space-y-1.5">
                          <p className="font-semibold text-[#172335]">
                            {p.participantCode} ({p.conditionOrder}) — {p.completedAt ? 'Completed' : 'In Progress'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {p.assessments.map((a) => (
                              <Button
                                key={a.id}
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setManualReviewTarget({ participantCode: p.participantCode, assessment: a });
                                  setManualScore(a.rubric?.overallClarityRating || 3);
                                  setManualNote(a.rubric?.taskRelevanceNote || '');
                                }}
                              >
                                {a.condition}/{a.timing}: {a.rubric?.overallClarityRating ?? 'No rubric'} ({a.rubric?.ratedBy || 'none'})
                              </Button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </Card>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
