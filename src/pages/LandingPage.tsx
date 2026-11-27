import { NATIVE_LANGUAGES, TUTOR_PROFILES } from '../../shared/personalization.mjs';
import { EneLogo } from '../components/ui/EneLogo.tsx';
import {
  LanguagesIcon,
  MicIcon,
  PhoneIcon,
  ShieldIcon,
  SparklesIcon,
  VideoIcon,
} from '../components/ui/Icons.tsx';
import { Badge, Button, Card } from '../components/ui/Primitives.tsx';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';

interface LandingPageProps {
  onboardingCompleted: boolean;
  isAuthenticated: boolean;
  onStartLearning: () => void;
  onStartConversation: () => void;
  onOpenDashboard: () => void;
  onOpenAuth: () => void;
}

export function LandingPage({
  onboardingCompleted,
  isAuthenticated,
  onStartLearning,
  onStartConversation,
  onOpenDashboard,
  onOpenAuth,
}: LandingPageProps) {
  return (
    <div className="min-h-dvh bg-[#F9F7F3] text-[#172335]">
      <header className="border-b border-[#E0DCD5] bg-[#FFFFFF]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <EneLogo size="sm" showFullName />
          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated ? (
              <Button variant="ghost" size="sm" onClick={onOpenDashboard}>
                Home
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={onOpenAuth}>
                Sign In
              </Button>
            )}
            <Button size="sm" onClick={onStartConversation}>
              <PhoneIcon className="h-3.5 w-3.5" />
              Start Conversation
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:space-y-12">
        {/* Hero */}
        <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-6">
            <Badge tone="cyan">
              <SparklesIcon className="h-3.5 w-3.5" />
              AI English Communication Companion
            </Badge>

            <h1 className="font-editorial text-[clamp(2rem,3.6vw,3rem)] font-semibold leading-[1.12] tracking-tight text-[#172335]">
              Think freely.
              <span className="block text-[#007D80]">Speak confidently.</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[#657080] sm:text-base">
              Practice real spoken English through calm, face-to-face style conversations with an
              attentive AI tutor. Speak hands-free, use your camera naturally, type when needed, and
              lean on your native language whenever you need the right phrasing.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={onStartConversation}>
                <PhoneIcon className="h-4 w-4" />
                Start Conversation
              </Button>
              <Button variant="secondary" size="lg" onClick={onStartLearning}>
                {onboardingCompleted ? 'Open Dashboard' : 'Personalize Setup'}
              </Button>
            </div>
          </div>

          {/* Realistic AI Tutor Quartet */}
          <div className="min-w-0 lg:col-span-6">
            <Card className="p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#172335]">Choose your AI tutor</h2>
                  <p className="text-xs text-[#657080]">
                    Four distinct voices—clearly identified as AI companions.
                  </p>
                </div>
                <Badge tone="emerald">Live Audio</Badge>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {TUTOR_PROFILES.map((tutor) => (
                  <div
                    key={tutor.id}
                    className="flex min-w-0 items-start gap-3 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3"
                  >
                    <TutorPortrait tutor={tutor} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#172335]">{tutor.name}</p>
                      <p className="truncate text-xs font-medium text-[#007D80]">{tutor.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[#657080]">
                        {tutor.specialization}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* Interaction Modes & Core Capabilities */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card className="p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F3F3] text-[#007D80]">
              <MicIcon className="h-5 w-5" />
            </div>
            <h2 className="font-editorial text-lg font-semibold text-[#172335]">
              Voice, Video & Text Modes
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#657080]">
              Talk naturally hands-free, turn on your local camera for a face-to-face call feel,
              send written messages mid-call, or opt into shared Visual Awareness when you want the
              tutor to see an object on camera.
            </p>
          </Card>

          <Card className="p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F3F3] text-[#007D80]">
              <LanguagesIcon className="h-5 w-5" />
            </div>
            <h2 className="font-editorial text-lg font-semibold text-[#172335]">
              Multilingual Comfort
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#657080]">
              Supports {NATIVE_LANGUAGES.filter((l) => l !== 'English').join(', ')}, and English.
              Mix words from your native language when you get stuck and get gentle, natural
              English phrasings back.
            </p>
          </Card>

          <Card className="p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F3F3] text-[#007D80]">
              <VideoIcon className="h-5 w-5" />
            </div>
            <h2 className="font-editorial text-lg font-semibold text-[#172335]">
              Personalized to Your Pace
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#657080]">
              Pick your proficiency level, goal, and correction preference—from relaxed
              Conversation First to structured Intensive Learning—with real session history saved
              locally.
            </p>
          </Card>
        </section>

        {/* Privacy */}
        <Card className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] text-[#007D80]">
              <ShieldIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172335]">
                Private Camera & Local-First Storage
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#657080]">
                Camera preview stays strictly local on your device unless you explicitly turn on
                Visual Awareness. Video footage is never recorded, API keys stay exclusively on the
                backend, and you can export or delete your local transcripts anytime.
              </p>
            </div>
          </div>
          <Button variant="secondary" size="md" className="shrink-0" onClick={onStartLearning}>
            {onboardingCompleted ? 'Open Dashboard' : 'Personalize Setup'}
          </Button>
        </Card>
      </main>
    </div>
  );
}
