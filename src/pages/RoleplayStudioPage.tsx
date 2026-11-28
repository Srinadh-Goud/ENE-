import { useEffect, useMemo, useState } from 'react';
import {
  CORRECTION_MODES,
  ENGLISH_LEVELS,
  NATIVE_LANGUAGES,
  TUTOR_PROFILES,
  type CorrectionModeId,
  type EnglishLevelId,
  type LearnerProfile,
  type NativeLanguage,
  type TutorId,
} from '../../shared/personalization.mjs';
import {
  DIFFICULTY_LEVELS,
  ROLEPLAY_CATEGORIES,
  ROLEPLAY_SCENARIOS,
  evaluateDifficultyRecommendation,
  getRoleplayScenarioById,
  type DifficultyLevelId,
  type RoleplayCategoryId,
  type RoleplayRuntimeContext,
  type RoleplayScenario,
} from '../../shared/roleplayAndAdaptive.mjs';
import type { InteractionModality } from '../analytics/types.ts';
import type { SessionFeedbackRecord } from '../feedback/types.ts';
import type { LearningMemoryState } from '../learning/types.ts';
import { generateCustomRoleplayScenario } from '../roleplay/roleplayClient.ts';
import type { E5AdaptiveMemoryState, RoleplaySessionRecord } from '../roleplay/types.ts';
import { SessionFeedbackCard } from '../components/feedback/SessionFeedbackCard.tsx';
import { HistoryIcon, PhoneIcon, TheaterIcon, TrashIcon } from '../components/ui/Icons.tsx';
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

interface RoleplayStudioPageProps {
  profile: LearnerProfile;
  learningMemory: LearningMemoryState;
  adaptiveMemory: E5AdaptiveMemoryState;
  initialScenarioId?: string | null;
  isCallActive: boolean;
  educationalMemoryConsent: boolean;
  accessToken?: string | null;
  onUpdateProfile: (patch: Partial<LearnerProfile>) => void;
  onSetDifficultyOverride: (diff: DifficultyLevelId) => void;
  onSaveCustomScenario: (scenario: RoleplayScenario) => void;
  onClearRoleplayHistory: () => void;
  onSaveVocabWord: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number], sessionId: string) => void;
  onStartRoleplay: (params: {
    roleplayContext: RoleplayRuntimeContext;
    modality: InteractionModality;
  }) => void;
}

export function RoleplayStudioPage({
  profile,
  learningMemory,
  adaptiveMemory,
  initialScenarioId = null,
  isCallActive,
  educationalMemoryConsent,
  accessToken,
  onUpdateProfile,
  onSetDifficultyOverride,
  onSaveCustomScenario,
  onClearRoleplayHistory,
  onSaveVocabWord,
  onStartRoleplay,
}: RoleplayStudioPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | RoleplayCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const allScenarios = useMemo(
    () => [...adaptiveMemory.customScenarios, ...ROLEPLAY_SCENARIOS],
    [adaptiveMemory.customScenarios]
  );

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    initialScenarioId || ROLEPLAY_SCENARIOS[0].id
  );

  useEffect(() => {
    if (initialScenarioId && getRoleplayScenarioById(initialScenarioId, adaptiveMemory.customScenarios)) {
      setSelectedScenarioId(initialScenarioId);
    }
  }, [initialScenarioId, adaptiveMemory.customScenarios]);

  const activeScenario = useMemo(
    () =>
      getRoleplayScenarioById(selectedScenarioId, adaptiveMemory.customScenarios) ||
      ROLEPLAY_SCENARIOS[0],
    [selectedScenarioId, adaptiveMemory.customScenarios]
  );

  const difficultyRecommendation = useMemo(
    () =>
      evaluateDifficultyRecommendation({
        currentDifficulty: adaptiveMemory.difficultyOverride || profile.englishLevel,
        roleplaySessions: adaptiveMemory.roleplaySessions,
        exerciseAttempts: learningMemory.exerciseAttempts,
        mistakes: learningMemory.mistakes,
      }),
    [
      adaptiveMemory.difficultyOverride,
      adaptiveMemory.roleplaySessions,
      learningMemory.exerciseAttempts,
      learningMemory.mistakes,
      profile.englishLevel,
    ]
  );

  const [difficulty, setDifficulty] = useState<DifficultyLevelId>(
    adaptiveMemory.difficultyOverride || activeScenario.defaultDifficulty || profile.englishLevel
  );
  const [modality, setModality] = useState<InteractionModality>('voice');
  const [learningObjective, setLearningObjective] = useState(activeScenario.learningObjective);
  const [durationMinutes, setDurationMinutes] = useState(activeScenario.suggestedDurationMinutes);

  useEffect(() => {
    setLearningObjective(activeScenario.learningObjective);
    setDurationMinutes(activeScenario.suggestedDurationMinutes);
    if (!adaptiveMemory.difficultyOverride) {
      setDifficulty(activeScenario.defaultDifficulty);
    }
  }, [activeScenario, adaptiveMemory.difficultyOverride]);

  // Custom roleplay builder state
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [customDescription, setCustomDescription] = useState('');
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customSourceNote, setCustomSourceNote] = useState<string | null>(null);

  // Selected historical review session
  const [reviewedSession, setReviewedSession] = useState<RoleplaySessionRecord | null>(null);

  const filteredScenarios = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allScenarios.filter((s) => {
      if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.aiRoleTitle.toLowerCase().includes(q)
      );
    });
  }, [allScenarios, selectedCategory, searchQuery]);

  const handleBuildCustomScenario = async () => {
    setCustomError(null);
    setCustomSourceNote(null);
    if (!customDescription.trim()) {
      setCustomError('Describe the real-life situation you want to practice first.');
      return;
    }

    setCustomLoading(true);
    try {
      const res = await generateCustomRoleplayScenario({
        situationDescription: customDescription.trim(),
        difficulty,
        englishLevel: profile.englishLevel,
        tutorId: profile.tutorId,
        accessToken,
      });

      if (res.status !== 'ok' || !res.scenario) {
        setCustomError(res.error || 'Could not validate this scenario description.');
        return;
      }

      onSaveCustomScenario(res.scenario);
      setSelectedScenarioId(res.scenario.id);
      setSelectedCategory('custom');
      setShowCustomBuilder(false);
      setCustomDescription('');
      setCustomSourceNote(
        res.source === 'ai_structured'
          ? 'Custom scenario structured and validated with AI.'
          : 'Structured offline via deterministic scenario validation.'
      );
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Custom scenario preparation failed.');
    } finally {
      setCustomLoading(false);
    }
  };

  const launchRoleplay = () => {
    const runtimeContext: RoleplayRuntimeContext = {
      scenarioId: activeScenario.id,
      category: activeScenario.category,
      title: activeScenario.title,
      aiRoleTitle: activeScenario.aiRoleTitle,
      difficulty,
      suggestedDurationMinutes: durationMinutes,
      learningObjective: learningObjective.trim() || activeScenario.learningObjective,
      objectives: activeScenario.objectives,
      aiBehavioralGuidance: activeScenario.aiBehavioralGuidance,
      customScenarioDescription: activeScenario.isCustom ? activeScenario.description : '',
      isCustom: Boolean(activeScenario.isCustom),
    };

    onStartRoleplay({ roleplayContext: runtimeContext, modality });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Roleplay Studio"
        subtitle="Practice realistic conversations with context-aware AI partners grounded in your goals—never rigid scripts."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowCustomBuilder((v) => !v)}
          >
            <TheaterIcon className="h-3.5 w-3.5" />
            {showCustomBuilder ? 'Hide Custom Builder' : 'Create Custom Roleplay'}
          </Button>
        }
      />

      {/* Adaptive Difficulty Suggestion Notice */}
      {difficultyRecommendation.sufficientEvidence &&
        difficultyRecommendation.recommendedDifficulty !== difficulty && (
          <Card className="border-[#007D80]/40 bg-[#E6F3F3]/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Badge tone="cyan">Adaptive Difficulty Suggestion</Badge>
                  <span className="text-xs text-[#657080]">{difficultyRecommendation.evidenceSummary}</span>
                </div>
                <p className="text-xs leading-relaxed text-[#172335]">
                  {difficultyRecommendation.reason}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setDifficulty(difficultyRecommendation.recommendedDifficulty);
                  onSetDifficultyOverride(difficultyRecommendation.recommendedDifficulty);
                }}
              >
                Switch to {difficultyRecommendation.recommendedDifficulty}
              </Button>
            </div>
          </Card>
        )}

      {/* Custom Scenario Builder */}
      {showCustomBuilder && (
        <Card className="space-y-3 border-[#007D80]/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#172335]">Describe Your Custom Situation</h2>
            <Badge tone="slate">Validated Before Starting</Badge>
          </div>
          <p className="text-xs text-[#657080]">
            Tell ENE who you are speaking with and what you want to handle (e.g., &ldquo;Calling an internet provider to fix a billing overcharge politely&rdquo;).
          </p>
          <textarea
            rows={3}
            value={customDescription}
            onChange={(e) => setCustomDescription(e.target.value)}
            placeholder="Describe the setting, the other person's role, and what you want to communicate..."
            className="w-full resize-none rounded-xl border border-[#DDD8CE] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#172335] placeholder:text-[#8B95A3] focus:border-[#007D80] focus:outline-none focus:ring-2 focus:ring-[#007D80]/20"
          />
          {customError && (
            <div className="rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] px-3 py-2 text-xs text-[#9F1239]">
              {customError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowCustomBuilder(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={customLoading || !customDescription.trim()}
              onClick={() => void handleBuildCustomScenario()}
            >
              {customLoading ? 'Preparing Scenario...' : 'Validate & Add Scenario'}
            </Button>
          </div>
        </Card>
      )}

      {customSourceNote && (
        <div className="rounded-xl border border-[#10B981]/30 bg-[#E7F8F2] px-4 py-2.5 text-xs text-[#047857]">
          {customSourceNote}
        </div>
      )}

      {/* Active Scenario Configuration Panel */}
      <Card className="space-y-4 border-[#007D80]/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cyan">Selected Scenario</Badge>
              <Badge tone="slate">AI Partner: {activeScenario.aiRoleTitle}</Badge>
              {activeScenario.isCustom && <Badge tone="emerald">Custom</Badge>}
            </div>
            <h2 className="font-editorial text-xl font-semibold text-[#172335]">
              {activeScenario.title}
            </h2>
            <p className="text-xs leading-relaxed text-[#4E5A6A]">{activeScenario.description}</p>
          </div>

          <Button size="md" disabled={isCallActive} onClick={launchRoleplay}>
            <PhoneIcon className="h-4 w-4" />
            {isCallActive ? 'Call Already Active' : 'Start Roleplay'}
          </Button>
        </div>

        {/* Transparent Scenario Objectives */}
        <div className="rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] p-3.5">
          <p className="text-xs font-semibold text-[#172335]">Transparent Evaluation Objectives</p>
          <ul className="mt-1.5 grid grid-cols-1 gap-1.5 text-xs text-[#4E5A6A] sm:grid-cols-2">
            {activeScenario.objectives.map((obj) => (
              <li key={obj} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#007D80]" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Pre-filled Learner Configuration Overrides */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FieldLabel label="Roleplay Difficulty">
            <SelectInput
              value={difficulty}
              onChange={(e) => {
                const next = e.target.value as DifficultyLevelId;
                setDifficulty(next);
                onSetDifficultyOverride(next);
              }}
            >
              {DIFFICULTY_LEVELS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Tutor Partner">
            <SelectInput
              value={profile.tutorId}
              onChange={(e) => onUpdateProfile({ tutorId: e.target.value as TutorId })}
            >
              {TUTOR_PROFILES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.title})
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Interaction Modality">
            <SelectInput
              value={modality}
              onChange={(e) => setModality(e.target.value as InteractionModality)}
            >
              <option value="voice">Voice Only (Real-time Speech)</option>
              <option value="text">Text Only (Live Chat Mode)</option>
              <option value="video">Video & Voice (Optional Camera)</option>
              <option value="multimodal">Voice + Text + Video Combined</option>
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="English Proficiency (Profile)">
            <SelectInput
              value={profile.englishLevel}
              onChange={(e) => onUpdateProfile({ englishLevel: e.target.value as EnglishLevelId })}
            >
              {ENGLISH_LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Correction Preference">
            <SelectInput
              value={profile.correctionMode}
              onChange={(e) => onUpdateProfile({ correctionMode: e.target.value as CorrectionModeId })}
            >
              {CORRECTION_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Native Support Language">
            <SelectInput
              value={profile.nativeLanguage}
              onChange={(e) => onUpdateProfile({ nativeLanguage: e.target.value as NativeLanguage })}
            >
              {NATIVE_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_180px]">
          <FieldLabel label="Personal Objective for This Session">
            <TextInput
              value={learningObjective}
              onChange={(e) => setLearningObjective(e.target.value)}
              maxLength={180}
            />
          </FieldLabel>
          <FieldLabel label="Suggested Duration (min)">
            <SelectInput
              value={String(durationMinutes)}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            >
              {[5, 6, 7, 8, 10, 12, 15].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </SelectInput>
          </FieldLabel>
        </div>

        {!educationalMemoryConsent && (
          <p className="text-[11px] text-[#657080]">
            Educational memory consent is disabled in Settings; roleplay history will not be saved persistently after the call.
          </p>
        )}
      </Card>

      {/* Scenario Browser */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                selectedCategory === 'all'
                  ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                  : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
              }`}
            >
              All ({allScenarios.length})
            </button>
            {ROLEPLAY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  selectedCategory === cat.id
                    ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                    : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-64">
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search interviews, viva, travel..."
              maxLength={80}
            />
          </div>
        </div>

        {filteredScenarios.length === 0 ? (
          <EmptyState
            icon={<TheaterIcon className="h-5 w-5" />}
            title="No matching scenarios"
            description="Try clearing the search filter or creating a custom scenario above."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredScenarios.map((sc) => {
              const isSelected = sc.id === activeScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(sc.id)}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-[#007D80] bg-[#E6F3F3]/45'
                      : 'border-[#E6E2DA] bg-[#FAF8F4] hover:border-[#007D80]/40'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge tone={sc.isCustom ? 'emerald' : 'slate'}>{sc.category}</Badge>
                      <span className="text-[11px] text-[#657080]">
                        {sc.defaultDifficulty} · ~{sc.suggestedDurationMinutes}m
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-[#172335]">{sc.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#657080]">{sc.description}</p>
                  </div>
                  <p className="mt-3 text-[11px] font-medium text-[#005D60]">
                    Partner: {sc.aiRoleTitle}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Post-Roleplay Review Detail & Roleplay History */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#172335]">Completed Roleplay History & Reviews</h3>
          {adaptiveMemory.roleplaySessions.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onClearRoleplayHistory}>
              <TrashIcon className="h-3.5 w-3.5" />
              Delete Roleplay History
            </Button>
          )}
        </div>

        {reviewedSession && (
          <div className="space-y-3 rounded-2xl border border-[#007D80]/30 bg-[#FAF8F4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge tone="cyan">Roleplay Session Review</Badge>
                <h4 className="mt-1 text-base font-semibold text-[#172335]">
                  {reviewedSession.scenarioTitle} ({reviewedSession.difficulty})
                </h4>
                <p className="text-xs text-[#657080]">
                  {new Date(reviewedSession.completedAt).toLocaleString()} · Modality: {reviewedSession.interactionModality} · Duration: {Math.floor(reviewedSession.durationSeconds / 60)}m {reviewedSession.durationSeconds % 60}s
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setReviewedSession(null)}>
                Close Review
              </Button>
            </div>

            {reviewedSession.analytics && (
              <div className="flex flex-wrap gap-3 rounded-xl border border-[#E6E2DA] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#4E5A6A]">
                <span>
                  Measured learner speaking:{' '}
                  <strong className="text-[#172335]">
                    {reviewedSession.analytics.speechMeasurements.learnerSpeakingSeconds !== null
                      ? `${reviewedSession.analytics.speechMeasurements.learnerSpeakingSeconds.toFixed(1)}s`
                      : 'Unavailable'}
                  </strong>
                </span>
                <span>
                  Turns:{' '}
                  <strong className="text-[#172335]">
                    {reviewedSession.analytics.speechMeasurements.learnerTurns}
                  </strong>
                </span>
                <span>
                  Rate:{' '}
                  <strong className="text-[#172335]">
                    {reviewedSession.analytics.transcriptMeasurements.speakingRateWpm !== null
                      ? `${reviewedSession.analytics.transcriptMeasurements.speakingRateWpm} WPM`
                      : 'Unavailable'}
                  </strong>
                </span>
              </div>
            )}

            <div className="text-xs text-[#4E5A6A]">
              <strong className="text-[#172335]">Objectives Targeted: </strong>
              {reviewedSession.objectives.join(' · ')}
            </div>

            {reviewedSession.feedback ? (
              <SessionFeedbackCard
                feedback={reviewedSession.feedback}
                cloudSynced={Boolean(reviewedSession.cloudSynced)}
                ephemeralOnly={!educationalMemoryConsent}
                onSaveVocabWord={(vocab) => onSaveVocabWord(vocab, reviewedSession.id)}
              />
            ) : (
              <p className="text-xs text-[#657080]">
                Educational AI feedback was not generated or saved for this roleplay session (e.g., short exchange or feedback consent off).
              </p>
            )}
          </div>
        )}

        {adaptiveMemory.roleplaySessions.length === 0 ? (
          <EmptyState
            icon={<HistoryIcon className="h-5 w-5" />}
            title="No completed roleplay sessions yet"
            description="Choose any scenario above and start a voice, video, or text roleplay to see objective reviews here."
          />
        ) : (
          <div className="space-y-2">
            {adaptiveMemory.roleplaySessions.map((rp) => (
              <div
                key={rp.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#172335]">{rp.scenarioTitle}</span>
                    <Badge tone="slate">{rp.difficulty}</Badge>
                    <Badge tone="cyan">{rp.interactionModality}</Badge>
                    {rp.feedbackAvailable && <Badge tone="emerald">Reviewed</Badge>}
                  </div>
                  <p className="text-[#657080]">
                    {new Date(rp.completedAt).toLocaleString()} · {rp.durationSeconds}s
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setReviewedSession(rp)}>
                  View Review
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
