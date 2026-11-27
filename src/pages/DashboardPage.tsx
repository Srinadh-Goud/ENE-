import { getCorrectionModeConfig, getTutorProfile } from '../../shared/personalization.mjs';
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
import { Badge, Button, Card, EmptyState, PhaseEBadge, SectionHeader } from '../components/ui/Primitives.tsx';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';
import type { LearnerMemoryState } from '../storage/learnerMemory.ts';
import type { AppRoute } from '../types/navigation.ts';

interface DashboardPageProps {
  memory: LearnerMemoryState;
  isCallActive: boolean;
  onNavigate: (route: AppRoute) => void;
  onStartLiveCall: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function DashboardPage({
  memory,
  isCallActive,
  onNavigate,
  onStartLiveCall,
}: DashboardPageProps) {
  const tutor = getTutorProfile(memory.profile.tutorId);
  const correction = getCorrectionModeConfig(memory.profile.correctionMode);
  const recentSessions = memory.sessions.slice(0, 3);

  const recommended = [
    {
      title: `5-minute chat with ${tutor.name}`,
      description: `Practice "${memory.profile.learningGoal}" in ${memory.profile.englishLevel} English.`,
      actionLabel: isCallActive ? 'Return to Call' : 'Start Live Call',
      onClick: onStartLiveCall,
      ready: true,
    },
    {
      title: 'Roleplay Studio',
      description: 'Structured interview, college, and everyday scenario practice.',
      actionLabel: 'Open Preview',
      onClick: () => onNavigate('roleplay'),
      ready: false,
    },
    {
      title: 'Native Language Bridge',
      description: `Turn ${memory.profile.nativeLanguage} thoughts into natural English expressions.`,
      actionLabel: 'Open Preview',
      onClick: () => onNavigate('bridge'),
      ready: false,
    },
  ];

  const modules: Array<{ route: AppRoute; title: string; subtitle: string; icon: typeof TheaterIcon }> = [
    { route: 'roleplay', title: 'Roleplay Studio', subtitle: 'Dynamic real-world scenarios', icon: TheaterIcon },
    { route: 'bridge', title: 'Native Language Bridge', subtitle: `${memory.profile.nativeLanguage} to English`, icon: LanguagesIcon },
    { route: 'grammar', title: 'Grammar Studio', subtitle: 'Structured sentence feedback', icon: SpellCheckIcon },
    { route: 'vocabulary', title: 'Vocabulary Vault', subtitle: 'Words from real calls', icon: BookIcon },
    { route: 'pronunciation', title: 'Pronunciation Lab', subtitle: 'Speaking clarity drills', icon: WaveformIcon },
    { route: 'mistakes', title: 'Mistake Memory', subtitle: 'Adaptive personal review', icon: BrainIcon },
  ];

  return (
    <div className="space-y-7">
      <SectionHeader
        title={memory.profile.learnerName ? `Welcome back, ${memory.profile.learnerName}` : 'Welcome to ENE'}
        subtitle="Think freely. Speak confidently. Your personalized voice companion is ready."
        action={
          <Button size="lg" onClick={onStartLiveCall}>
            <PhoneIcon className="h-4 w-4" />
            {isCallActive ? 'Return to Live Call' : 'Start Live Conversation'}
          </Button>
        }
      />

      {/* Hero row: Active Tutor + Goals */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="flex flex-col justify-between bg-gradient-to-br from-[#0e172c] to-[#0c1222] p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-5">
            <TutorPortrait tutor={tutor} size="lg" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">Selected Tutor</Badge>
                <Badge tone="slate">Voice: {tutor.voiceName}</Badge>
              </div>
              <h2 className="text-xl font-semibold text-white">
                {tutor.name} — {tutor.title}
              </h2>
              <p className="text-sm text-slate-300">{tutor.description}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
            <div className="flex flex-wrap gap-2 text-xs text-slate-400">
              <span className="rounded-lg bg-slate-900 px-2.5 py-1">
                Native: <strong className="text-slate-200">{memory.profile.nativeLanguage}</strong>
              </span>
              <span className="rounded-lg bg-slate-900 px-2.5 py-1">
                Level: <strong className="text-slate-200">{memory.profile.englishLevel}</strong>
              </span>
              <span className="rounded-lg bg-slate-900 px-2.5 py-1">
                Correction: <strong className="text-slate-200">{correction.label}</strong>
              </span>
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

        <Card className="flex flex-col justify-between p-6">
          <div>
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Your Learning Focus
            </span>
            <h3 className="mt-2 text-base font-semibold text-white">{memory.profile.learningGoal}</h3>
            {memory.profile.interests ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Interests: <span className="text-slate-200">{memory.profile.interests}</span>
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Add conversation interests in Settings to personalize topics further.
              </p>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5 text-xs">
            <p className="font-medium text-slate-300">Saved Session Context</p>
            <p className="mt-1 text-slate-400">
              {memory.observations.length > 0
                ? memory.observations[memory.observations.length - 1]
                : 'No conversation notes yet. Notes are recorded only after real calls.'}
            </p>
          </div>
        </Card>
      </div>

      {/* Continue Learning & Recent History */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Continue Learning</h2>
            <Badge tone="emerald">Live Engine Ready</Badge>
          </div>
          <div className="space-y-3">
            {recommended.map((item) => (
              <div
                key={item.title}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-white">{item.title}</p>
                    {!item.ready && <PhaseEBadge />}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{item.description}</p>
                </div>
                <Button variant={item.ready ? 'primary' : 'secondary'} size="sm" onClick={item.onClick}>
                  {item.actionLabel}
                </Button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recent Conversation History</h2>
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
              description="Start your first live call with an AI tutor. Completed calls and transcripts appear here automatically."
              action={
                <Button size="sm" onClick={onStartLiveCall}>
                  Start First Call
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {recentSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">
                      {sess.tutorName} · {formatDuration(sess.durationSeconds)}
                    </p>
                    <p className="text-xs text-slate-400">
                      {new Date(sess.startedAt).toLocaleString()} · {sess.transcripts.length} turns
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('history')}>
                    Open
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Quick access to modules */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">Learning Studios</h2>
          <span className="text-xs text-slate-400">
            UI layouts ready · Interactive module engines arriving in Phase E
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.route}
                type="button"
                onClick={() => onNavigate(mod.route)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#0c1222]/80 p-4 text-left transition hover:border-slate-700 hover:bg-slate-900"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-cyan-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{mod.title}</p>
                    <p className="text-xs text-slate-400">{mod.subtitle}</p>
                  </div>
                </div>
                <Badge tone="violet">Phase E</Badge>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
