import { useState } from 'react';
import { NATIVE_LANGUAGES } from '../../shared/personalization.mjs';
import {
  BookIcon,
  BrainIcon,
  ChartIcon,
  LanguagesIcon,
  PhoneIcon,
  SpellCheckIcon,
  TheaterIcon,
  WaveformIcon,
} from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  PhaseEBadge,
  SectionHeader,
  SelectInput,
  TextInput,
} from '../components/ui/Primitives.tsx';
import type { LearnerMemoryState } from '../storage/learnerMemory.ts';

function PhaseENotice({ moduleName }: { moduleName: string }) {
  return (
    <div className="rounded-xl border border-[#DDD6EE] bg-[#F4F1FA] px-4 py-3 text-xs leading-relaxed text-[#55417A]">
      <strong className="font-semibold">{moduleName} workspace ready:</strong> This interface is
      prepared for <strong>Phase E</strong>. Automated scoring and module AI generation are
      disabled until Phase E so no simulated results are shown.
    </div>
  );
}

const ROLEPLAY_SCENARIOS = [
  { title: 'Job & Internship Interview', goal: 'Introduce yourself clearly and answer follow-up questions.' },
  { title: 'College Seminar Discussion', goal: 'Share an opinion politely and ask clarifying questions.' },
  { title: 'Restaurant & Cafe Ordering', goal: 'Ask about menu items, dietary options, and the bill.' },
  { title: 'Travel & Asking Directions', goal: 'Ask for routes, landmarks, and transit timings clearly.' },
  { title: 'Workplace Team Standup', goal: 'Give a concise progress update and mention blockers.' },
  { title: 'Making New Friends', goal: 'Start casual small talk and keep a warm conversation going.' },
];

export function RoleplayStudioPage({ onStartLiveCall }: { onStartLiveCall: () => void }) {
  const [selected, setSelected] = useState(ROLEPLAY_SCENARIOS[0].title);
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Roleplay Studio"
        subtitle="Structured real-world speaking scenarios with adaptive AI partners."
        action={<PhaseEBadge />}
      />
      <PhaseENotice moduleName="Roleplay Studio" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {ROLEPLAY_SCENARIOS.map((sc) => {
          const isSelected = sc.title === selected;
          return (
            <Card
              key={sc.title}
              className={`flex flex-col justify-between p-5 ${
                isSelected ? 'border-[#007D80]' : ''
              }`}
            >
              <div>
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F3F3] text-[#007D80]">
                  <TheaterIcon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-[#172335]">{sc.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#657080]">{sc.goal}</p>
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  variant={isSelected ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setSelected(sc.title)}
                >
                  {isSelected ? 'Selected' : 'Preview'}
                </Button>
                <Button variant="ghost" size="sm" disabled>
                  Phase E
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="text-xs text-[#657080]">
          Want to practice <strong className="text-[#172335]">{selected}</strong> right now? Bring
          it up directly in the Live Companion room.
        </div>
        <Button size="sm" onClick={onStartLiveCall}>
          <PhoneIcon className="h-3.5 w-3.5" />
          Open Live Companion
        </Button>
      </Card>
    </div>
  );
}

export function NativeBridgePage({ defaultLanguage }: { defaultLanguage: string }) {
  const [sourceLang, setSourceLang] = useState(defaultLanguage);
  const [thought, setThought] = useState('');

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Native Language Bridge"
        subtitle="Express a thought in your native language and see natural English ways to say it."
        action={<PhaseEBadge />}
      />
      <PhaseENotice moduleName="Native Language Bridge" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-4 p-6">
          <FieldLabel label="Source Language">
            <SelectInput value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
              {NATIVE_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label={`What do you want to say in ${sourceLang}?`}>
            <textarea
              rows={4}
              value={thought}
              onChange={(e) => setThought(e.target.value)}
              placeholder={`Type a sentence or thought in ${sourceLang} (romanized or native script)...`}
              className="w-full rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-3.5 text-sm text-[#172335] placeholder-[#8A94A3] focus:border-[#007D80] focus:outline-none focus:ring-2 focus:ring-[#007D80]/15"
            />
          </FieldLabel>

          <Button disabled>Translate & Explain (Phase E)</Button>
        </Card>

        <Card className="p-6">
          <EmptyState
            icon={<LanguagesIcon className="h-5 w-5" />}
            title="AI Language Bridge awaits Phase E"
            description="When Phase E connects the structured text endpoint, natural English phrasings, simpler alternatives, and native-language explanations will appear here."
          />
        </Card>
      </div>
    </div>
  );
}

export function GrammarStudioPage() {
  const [sentence, setSentence] = useState('');
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Grammar Studio"
        subtitle="Check sentence structure with simple, supportive explanations and natural alternatives."
        action={<PhaseEBadge />}
      />
      <PhaseENotice moduleName="Grammar Studio" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-4 p-6">
          <FieldLabel label="Your Sentence">
            <textarea
              rows={4}
              value={sentence}
              onChange={(e) => setSentence(e.target.value)}
              placeholder="Write an English sentence you want feedback on..."
              className="w-full rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-3.5 text-sm text-[#172335] placeholder-[#8A94A3] focus:border-[#007D80] focus:outline-none focus:ring-2 focus:ring-[#007D80]/15"
            />
          </FieldLabel>
          <Button disabled>Analyze Sentence (Phase E)</Button>
        </Card>

        <Card className="p-6">
          <EmptyState
            icon={<SpellCheckIcon className="h-5 w-5" />}
            title="Structured feedback output ready for Phase E"
            description="Corrected sentence, mistake category, plain explanation, and natural alternatives will render here once Phase E analysis is connected."
          />
        </Card>
      </div>
    </div>
  );
}

export function VocabularyVaultPage() {
  const [query, setQuery] = useState('');
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Vocabulary Vault"
        subtitle="Useful words and natural phrases extracted from your real conversations."
        action={<PhaseEBadge />}
      />
      <PhaseENotice moduleName="Vocabulary Vault" />

      <Card className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full max-w-sm">
            <TextInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter saved words or phrases..."
            />
          </div>
          <Button variant="secondary" size="sm" disabled>
            Practice Sentence (Phase E)
          </Button>
        </div>

        <EmptyState
          icon={<BookIcon className="h-5 w-5" />}
          title="Your Vocabulary Vault is empty"
          description="No placeholder words are seeded. In Phase E, useful phrases discovered during your live conversations will appear here."
        />
      </Card>
    </div>
  );
}

export function PronunciationLabPage() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Pronunciation Lab"
        subtitle="Practice speaking clarity with honest transcript-based word matching."
        action={<PhaseEBadge />}
      />
      <PhaseENotice moduleName="Pronunciation Lab" />

      <Card className="space-y-5 p-6">
        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-[#657080]">
            Practice Prompt Slot
          </p>
          <p className="mt-1.5 text-base font-medium text-[#172335]">
            "Could you clarify the schedule for tomorrow’s team meeting?"
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button disabled>Record Attempt (Phase E)</Button>
          <Badge tone="slate">Metric: Transcript-Based Word Accuracy (unavailable until Phase E)</Badge>
        </div>

        <EmptyState
          icon={<WaveformIcon className="h-5 w-5" />}
          title="No pronunciation attempt recorded"
          description="Pronunciation scoring is never fabricated without an actual microphone recording and transcript comparison."
        />
      </Card>
    </div>
  );
}

export function MistakeMemoryPage() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Mistake Memory"
        subtitle="Track recurring expression gaps from real conversations and turn them into focused drills."
        action={<PhaseEBadge />}
      />
      <PhaseENotice moduleName="Mistake Memory" />

      <Card className="p-6">
        <EmptyState
          icon={<BrainIcon className="h-5 w-5" />}
          title="No recorded mistakes yet"
          description="Phase E will asynchronously extract genuine recurring mistakes from completed sessions without delaying live conversation responses."
        />
      </Card>
    </div>
  );
}

export function ProgressAnalyticsPage({ memory }: { memory: LearnerMemoryState }) {
  const totalSessions = memory.sessions.length;
  const totalSeconds = memory.sessions.reduce((acc, s) => acc + s.durationSeconds, 0);
  const totalTurns = memory.sessions.reduce((acc, s) => acc + s.transcripts.length, 0);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;

  const sessionsWithAnalytics = memory.sessions.filter((s) => s.analytics);
  const measuredSpeakingSeconds = sessionsWithAnalytics.reduce(
    (acc, s) => acc + (s.analytics?.speechMeasurements.learnerSpeakingSeconds ?? 0),
    0
  );
  const wpmSamples = sessionsWithAnalytics
    .map((s) => s.analytics?.transcriptMeasurements.speakingRateWpm)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgWpm =
    wpmSamples.length > 0
      ? Math.round((wpmSamples.reduce((a, b) => a + b, 0) / wpmSamples.length) * 10) / 10
      : null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Progress Analytics"
        subtitle="Calculated strictly from your actual stored sessions—never fabricated streaks or scores."
        action={<Badge tone="cyan">Measured Session Data</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs text-[#657080]">Recorded Sessions</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#172335]">{totalSessions}</p>
          <p className="mt-1 text-[11px] text-[#657080]">Actual local session count</p>
        </Card>

        <Card className="p-5">
          <p className="text-xs text-[#657080]">Total Call Duration</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#172335]">
            {mins}m {secs}s
          </p>
          <p className="mt-1 text-[11px] text-[#657080]">
            Learner speaking time:{' '}
            {sessionsWithAnalytics.length > 0
              ? `${measuredSpeakingSeconds.toFixed(1)}s`
              : 'Unavailable'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs text-[#657080]">Captured Transcript Turns</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#172335]">{totalTurns}</p>
          <p className="mt-1 text-[11px] text-[#657080]">
            Avg speaking rate: {avgWpm !== null ? `${avgWpm} WPM` : 'Unavailable'}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#657080]">Vocab & Mistake Metrics</p>
            <PhaseEBadge />
          </div>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#657080]">—</p>
          <p className="mt-1 text-[11px] text-[#657080]">Available after Phase E2 extraction</p>
        </Card>
      </div>

      {totalSessions === 0 && (
        <Card className="p-6">
          <EmptyState
            icon={<ChartIcon className="h-5 w-5" />}
            title="No session analytics yet"
            description="Complete a conversation in the Live Companion room to record real duration and turn counts. Weekly charts and proficiency claims are never fabricated."
          />
        </Card>
      )}
    </div>
  );
}
