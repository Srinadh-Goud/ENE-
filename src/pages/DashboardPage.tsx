import { getEffectiveVocabularyStatus } from '../../shared/learningMemory.mjs';
import { getCorrectionModeConfig, getTutorProfile } from '../../shared/personalization.mjs';
import {
  LEARNING_PATHWAYS,
  buildAdaptiveRecommendations,
  evaluateDifficultyRecommendation,
  getPathwayById,
  type DifficultyLevelId,
} from '../../shared/roleplayAndAdaptive.mjs';
import {
  BookIcon,
  BrainIcon,
  HistoryIcon,
  LanguagesIcon,
  PhoneIcon,
  SpellCheckIcon,
  TheaterIcon,
  WaveformIcon,
} from '../components/ui/Icons.tsx';
import { Badge, Button, Card, EmptyState, SectionHeader } from '../components/ui/Primitives.tsx';
import type { LearningMemoryState } from '../learning/types.ts';
import type { E4PracticeMemoryState } from '../practice/types.ts';
import type { E5AdaptiveMemoryState } from '../roleplay/types.ts';
import type { LearnerMemoryState } from '../storage/learnerMemory.ts';
import type { AppRoute } from '../types/navigation.ts';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';

interface DashboardPageProps {
  memory: LearnerMemoryState;
  learningMemory: LearningMemoryState;
  practiceMemory?: E4PracticeMemoryState;
  adaptiveMemory?: E5AdaptiveMemoryState;
  isCallActive: boolean;
  onNavigate: (route: AppRoute) => void;
  onStartLiveCall: () => void;
  onOpenGrammarTopic: (topicId: string) => void;
  onOpenRoleplayScenario?: (scenarioId: string) => void;
  onSelectPathway?: (pathwayId: string | null) => void;
  onTogglePathwayActivity?: (activityId: string) => void;
  onApplyDifficultyOverride?: (diff: DifficultyLevelId) => void;
  onDismissRecommendation: (id: string) => void;
}

export function getTimeBasedGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function DashboardPage({
  memory,
  learningMemory,
  practiceMemory,
  adaptiveMemory,
  isCallActive,
  onNavigate,
  onStartLiveCall,
  onOpenGrammarTopic,
  onOpenRoleplayScenario,
  onSelectPathway,
  onTogglePathwayActivity,
  onApplyDifficultyOverride,
  onDismissRecommendation,
}: DashboardPageProps) {
  const tutor = getTutorProfile(memory.profile.tutorId);
  const correction = getCorrectionModeConfig(memory.profile.correctionMode);
  const recentSessions = memory.sessions.slice(0, 3);
  const greetingPrefix = getTimeBasedGreeting();
  const greetingTitle = memory.profile.learnerName
    ? `${greetingPrefix}, ${memory.profile.learnerName}`
    : `${greetingPrefix}`;

  const dueVocabCount = learningMemory.vocabulary.filter(
    (v) => getEffectiveVocabularyStatus(v) === 'due'
  ).length;

  const recommendations = buildAdaptiveRecommendations({
    profile: memory.profile,
    sessions: memory.sessions,
    learningMemory,
    practiceMemory,
    adaptiveMemory,
  });

  const activePathway = getPathwayById(adaptiveMemory?.selectedPathwayId);
  const completedIds = new Set(adaptiveMemory?.completedActivityIds || []);
  const diffEval = evaluateDifficultyRecommendation({
    currentDifficulty: adaptiveMemory?.difficultyOverride || memory.profile.englishLevel,
    roleplaySessions: adaptiveMemory?.roleplaySessions || [],
    exerciseAttempts: learningMemory.exerciseAttempts,
    mistakes: learningMemory.mistakes,
  });

  const studios: Array<{
    route: AppRoute;
    title: string;
    subtitle: string;
    icon: typeof TheaterIcon;
  }> = [
    { route: 'roleplay', title: 'Roleplay Studio', subtitle: `${adaptiveMemory?.roleplaySessions.length || 0} completed roleplays`, icon: TheaterIcon },
    { route: 'bridge', title: 'Language Bridge', subtitle: `${memory.profile.nativeLanguage} to natural English`, icon: LanguagesIcon },
    { route: 'pronunciation', title: 'Pronunciation Lab', subtitle: 'Clarity & word-alignment practice', icon: WaveformIcon },
    { route: 'grammar', title: 'Grammar Studio', subtitle: 'Personalized lessons & drills', icon: SpellCheckIcon },
    { route: 'vocabulary', title: 'Vocabulary Vault', subtitle: `${learningMemory.vocabulary.length} saved · ${dueVocabCount} due`, icon: BookIcon },
    { route: 'mistakes', title: 'Mistake Memory', subtitle: `${learningMemory.mistakes.length} tracked concepts`, icon: BrainIcon },
  ];

  const handleRecAction = (rec: (typeof recommendations)[number]) => {
    if (rec.type === 'grammar') {
      onOpenGrammarTopic(rec.targetId);
      return;
    }
    if (rec.type === 'roleplay' && onOpenRoleplayScenario) {
      onOpenRoleplayScenario(rec.targetId);
      return;
    }
    onNavigate(rec.route);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title={greetingTitle}
        subtitle={`${memory.profile.englishLevel} English · Goal: ${memory.profile.learningGoal}`}
        action={
          <Button size="md" onClick={onStartLiveCall}>
            <PhoneIcon className="h-4 w-4" />
            {isCallActive ? 'Return to Conversation' : 'Start Conversation'}
          </Button>
        }
      />

      {/* Primary Conversation & Selected Tutor */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="flex min-w-0 flex-col justify-between p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-5">
            <TutorPortrait tutor={tutor} size="lg" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">Selected AI Tutor</Badge>
                <Badge tone="slate">Voice: {tutor.voiceName}</Badge>
              </div>
              <h2 className="font-editorial text-xl font-semibold text-[#172335]">
                {tutor.name} — {tutor.title}
              </h2>
              <p className="text-sm leading-relaxed text-[#657080]">{tutor.description}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E0DCD5] pt-4">
            <div className="flex flex-wrap gap-2 text-xs text-[#657080]">
              <span className="rounded-lg bg-[#F5F2EC] px-2.5 py-1">
                Native: <strong className="text-[#172335]">{memory.profile.nativeLanguage}</strong>
              </span>
              <span className="rounded-lg bg-[#F5F2EC] px-2.5 py-1">
                Feedback: <strong className="text-[#172335]">{correction.label}</strong>
              </span>
              {memory.profile.interests && (
                <span className="rounded-lg bg-[#F5F2EC] px-2.5 py-1">
                  Interests: <strong className="text-[#172335]">{memory.profile.interests}</strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => onNavigate('settings')}>
                Change Tutor
              </Button>
              <Button size="sm" onClick={onStartLiveCall}>
                {isCallActive ? 'Open Call' : `Talk with ${tutor.name}`}
              </Button>
            </div>
          </div>
        </Card>

        {/* Genuine Observations */}
        <Card className="flex min-w-0 flex-col justify-between p-5 lg:col-span-4">
          <div>
            <span className="text-xs font-medium uppercase tracking-wider text-[#657080]">
              Learning Context
            </span>
            <h3 className="mt-1.5 text-sm font-semibold text-[#172335]">
              Genuine Session Observations
            </h3>
            {memory.observations.length > 0 ? (
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#657080]">
                {memory.observations.slice(-3).reverse().map((obs, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-3 py-2 text-[#172335]"
                  >
                    {obs}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-[#657080]">
                No observations recorded yet. Notes appear here only after real spoken conversations
                with your tutor.
              </p>
            )}
          </div>

          <div className="mt-4 pt-2">
            <Button variant="ghost" size="sm" onClick={() => onNavigate('settings')}>
              Update Goals & Profile
            </Button>
          </div>
        </Card>
      </div>

      {/* Personalized Learning Pathways & Adaptive Difficulty */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#172335]">Personalized Learning Pathways</h2>
            <p className="text-xs text-[#657080]">
              Optional flexible study tracks connecting Roleplay, Grammar, Vocabulary, Bridge, and Pronunciation. Switch or leave anytime.
            </p>
          </div>
          {activePathway && onSelectPathway && (
            <Button variant="ghost" size="sm" onClick={() => onSelectPathway(null)}>
              Leave Pathway
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LEARNING_PATHWAYS.map((pw) => {
            const selected = activePathway?.id === pw.id;
            return (
              <button
                key={pw.id}
                type="button"
                onClick={() => onSelectPathway?.(pw.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  selected
                    ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                    : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
                }`}
              >
                {pw.title}
              </button>
            );
          })}
        </div>

        {activePathway ? (
          <div className="space-y-3 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#172335]">{activePathway.title}</p>
                <p className="text-xs text-[#657080]">{activePathway.description}</p>
              </div>
              <Badge tone="cyan">
                {activePathway.activities.filter((a) => completedIds.has(a.id)).length} / {activePathway.activities.length} Completed
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {activePathway.activities.map((act) => {
                const done = completedIds.has(act.id);
                return (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] px-3.5 py-2.5"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => onTogglePathwayActivity?.(act.id)}
                        className="h-4 w-4 rounded accent-[#007D80]"
                      />
                      <span className={done ? 'text-[#657080] line-through' : 'font-medium text-[#172335]'}>
                        {act.title}
                      </span>
                    </label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (act.kind === 'roleplay' && onOpenRoleplayScenario) {
                          onOpenRoleplayScenario(act.targetId);
                        } else if (act.kind === 'grammar') {
                          onOpenGrammarTopic(act.targetId);
                        } else {
                          onNavigate(act.moduleRoute);
                        }
                      }}
                    >
                      Open
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#657080]">
            Select any pathway above for a suggested set of practice activities, or jump straight into any studio below.
          </p>
        )}

        {diffEval.sufficientEvidence &&
          diffEval.recommendedDifficulty !== (adaptiveMemory?.difficultyOverride || memory.profile.englishLevel) &&
          onApplyDifficultyOverride && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#007D80]/40 bg-[#E6F3F3]/45 px-4 py-2.5 text-xs">
              <span className="text-[#172335]">
                <strong className="font-semibold">Difficulty note: </strong>
                {diffEval.reason}
              </span>
              <Button size="sm" onClick={() => onApplyDifficultyOverride(diffEval.recommendedDifficulty)}>
                Try {diffEval.recommendedDifficulty} Roleplays
              </Button>
            </div>
          )}
      </Card>

      {/* Recommendations & Recent Conversations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0 space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#172335]">Daily Adaptive Practice</h2>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <Badge tone="cyan">{learningMemory.vocabulary.length} vocab</Badge>
              <Badge tone={dueVocabCount > 0 ? 'amber' : 'slate'}>{dueVocabCount} due</Badge>
              <Badge tone="slate">{learningMemory.mistakes.length} concepts</Badge>
            </div>
          </div>

          <div className="space-y-2.5">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-semibold text-[#172335]">{rec.title}</p>
                    <Badge tone={rec.isPersonalized ? 'emerald' : 'slate'}>
                      {rec.isPersonalized ? 'Personalized' : 'Starter Suggestion'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#657080]">{rec.reason}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" onClick={() => handleRecAction(rec)}>
                    Continue
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onDismissRecommendation(rec.id)}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="min-w-0 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#172335]">Recent Conversations</h2>
            {memory.sessions.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => onNavigate('history')}>
                View all
              </Button>
            )}
          </div>

          {recentSessions.length === 0 ? (
            <EmptyState
              icon={<HistoryIcon className="h-5 w-5" />}
              title="No recorded conversations yet"
              description="Completed voice, video, or text conversations appear here with their real duration and transcript."
              action={
                <Button size="sm" onClick={onStartLiveCall}>
                  Start First Conversation
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {recentSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#172335]">
                      {sess.tutorName}
                      {sess.roleplayContext ? ` · ${sess.roleplayContext.scenarioTitle}` : ''} · {formatDuration(sess.durationSeconds)}
                    </p>
                    <p className="text-xs text-[#657080]">
                      {new Date(sess.startedAt).toLocaleString()} · {sess.transcripts.length} turns
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('history')}>
                    Read
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Practice Studios */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#172335]">Practice Studios</h2>
          <span className="text-xs text-[#657080]">
            All E1–E5 intelligent communication studios active
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {studios.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.route}
                type="button"
                onClick={() => onNavigate(mod.route)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E0DCD5] bg-[#FFFFFF] p-4 text-left transition hover:border-[#007D80]/50 hover:bg-[#F5F2EC]/50"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F3F3] text-[#007D80]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#172335]">{mod.title}</p>
                    <p className="text-xs text-[#657080]">{mod.subtitle}</p>
                  </div>
                </div>
                <Badge tone="cyan">Active</Badge>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
