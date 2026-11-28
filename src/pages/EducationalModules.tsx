import { ChartIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Card,
  EmptyState,
  SectionHeader,
} from '../components/ui/Primitives.tsx';
import type { LearningMemoryState } from '../learning/types.ts';
import type { LearnerMemoryState } from '../storage/learnerMemory.ts';

export function ProgressAnalyticsPage({
  memory,
  learningMemory,
}: {
  memory: LearnerMemoryState;
  learningMemory?: LearningMemoryState;
}) {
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
          <p className="text-xs text-[#657080]">Vocabulary & Mistake Concepts</p>
          <p className="mt-2 font-editorial text-3xl font-semibold text-[#172335]">
            {learningMemory ? `${learningMemory.vocabulary.length} / ${learningMemory.mistakes.length}` : '0 / 0'}
          </p>
          <p className="mt-1 text-[11px] text-[#657080]">Saved words / tracked grammar concepts</p>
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
