import { NATIVE_LANGUAGES, TUTOR_PROFILES } from '../../shared/personalization.mjs';
import {
  LanguagesIcon,
  MicIcon,
  PhoneIcon,
  ShieldIcon,
  SparklesIcon,
  WaveformIcon,
} from '../components/ui/Icons.tsx';
import { Badge, Button, Card } from '../components/ui/Primitives.tsx';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';

interface LandingPageProps {
  onboardingCompleted: boolean;
  onStartLearning: () => void;
  onStartConversation: () => void;
  onOpenDashboard: () => void;
}

export function LandingPage({
  onboardingCompleted,
  onStartLearning,
  onStartConversation,
  onOpenDashboard,
}: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100">
      {/* Subtle atmospheric header gradient */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-gradient-to-b from-blue-950/30 via-cyan-950/10 to-transparent" />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-cyan-500 to-violet-500 text-sm font-bold text-white shadow-sm">
            E
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight text-white">ENE</span>
            <span className="ml-2 hidden text-xs text-slate-400 sm:inline">
              Ee Nagaraniki Emaindi
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {onboardingCompleted && (
            <Button variant="ghost" size="sm" onClick={onOpenDashboard}>
              Dashboard
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onStartConversation}>
            <PhoneIcon className="h-3.5 w-3.5" />
            Live Companion
          </Button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-20 px-5 pb-20 pt-8 sm:px-8 sm:pt-14">
        {/* Hero */}
        <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Badge tone="cyan">
              <SparklesIcon className="h-3.5 w-3.5" />
              Real-Time Multilingual AI Communication Companion
            </Badge>

            <h1 className="text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
              Think freely.
              <span className="block bg-gradient-to-r from-blue-400 via-cyan-300 to-violet-300 bg-clip-text text-transparent">
                Speak confidently.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-300">
              ENE (Ee Nagaraniki Emaindi) helps you build real spoken English confidence through
              natural, unhurried voice conversations. Speak hands-free, mix words from your native
              language when you get stuck, and practice with an attentive AI companion rather than a
              rigid grammar drill.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={onStartLearning}>
                {onboardingCompleted ? 'Open My Workspace' : 'Start Learning'}
              </Button>
              <Button variant="secondary" size="lg" onClick={onStartConversation}>
                <PhoneIcon className="h-4 w-4 text-cyan-300" />
                Start Conversation
              </Button>
            </div>
          </div>

          {/* Tutor preview grid */}
          <div className="lg:col-span-5">
            <Card className="border-slate-800/90 p-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  AI Tutor Companions
                </span>
                <Badge tone="emerald">Live Native Audio</Badge>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {TUTOR_PROFILES.map((tutor) => (
                  <div
                    key={tutor.id}
                    className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <TutorPortrait tutor={tutor} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{tutor.name}</p>
                        <p className="truncate text-[11px] text-cyan-300">{tutor.title}</p>
                      </div>
                    </div>
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                      {tutor.specialization}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* Core pillars */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-950/70 text-cyan-300">
              <WaveformIcon className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-white">Natural Voice Conversation</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Your tutor greets you first and listens hands-free. Pause to think, change topics, or
              interrupt naturally mid-sentence without clicking a mic button after every line.
            </p>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-950/70 text-blue-300">
              <LanguagesIcon className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-white">Multilingual Bridge</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Designed for speakers of {NATIVE_LANGUAGES.filter((l) => l !== 'English').join(', ')},
              and English. Express a thought naturally when stuck and learn the natural English phrasing.
            </p>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-950/70 text-violet-300">
              <SparklesIcon className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-white">Personalized Learning</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Adapt English complexity, tutor personality, and grammar correction style from casual
              Conversation First to Intensive Learning based on your comfort and goals.
            </p>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-950/70 text-emerald-300">
              <MicIcon className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-white">Real-World Practice</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Build confidence for college discussions, interviews, travel, and everyday social
              conversations in a patient, judgment-free environment.
            </p>
          </Card>
        </section>

        {/* Privacy note */}
        <section>
          <Card className="flex flex-col justify-between gap-5 border-slate-800/80 p-6 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-cyan-300">
                <ShieldIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">Privacy & Honest AI Design</h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
                  Your preferences and recorded session transcripts stay in your browser’s local
                  storage with export and deletion controls. API credentials remain strictly on the
                  backend server, and raw microphone recordings are never persisted on disk.
                </p>
              </div>
            </div>
            <Button variant="secondary" size="md" className="shrink-0" onClick={onStartLearning}>
              {onboardingCompleted ? 'Go to Home' : 'Personalize Setup'}
            </Button>
          </Card>
        </section>
      </main>
    </div>
  );
}
