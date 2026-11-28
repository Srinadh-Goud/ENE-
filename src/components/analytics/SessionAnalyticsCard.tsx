import type {
  MetricAvailability,
  SessionAnalyticsRecord,
  TimelineRole,
} from '../../analytics/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';

interface SessionAnalyticsCardProps {
  analytics: SessionAnalyticsRecord;
  cloudSynced?: boolean;
  ephemeralOnly?: boolean;
  compact?: boolean;
  onDismiss?: () => void;
}

function formatSeconds(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return 'Unavailable';
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${m}m ${rem}s`;
}

function formatMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return 'Unavailable';
  return `${Math.round(ms)} ms`;
}

function availabilityLabel(status: MetricAvailability): string {
  if (status === 'not_applicable') return 'Not applicable in text-only mode';
  if (status === 'insufficient_data') return 'Insufficient audio or transcript data';
  if (status === 'unavailable') return 'Unavailable';
  return '';
}

const TIMELINE_STYLE: Record<TimelineRole, { bg: string; label: string }> = {
  learner: { bg: 'bg-[#007D80]', label: 'Learner speaking' },
  tutor: { bg: 'bg-[#172335]', label: 'Tutor speaking' },
  pause: { bg: 'bg-[#D99B26]', label: 'Learner pause' },
  muted: { bg: 'bg-[#94A3B8]', label: 'Mic muted' },
  disconnected: { bg: 'bg-[#C83746]', label: 'Disconnected' },
};

const MODALITY_LABELS: Record<SessionAnalyticsRecord['interactionMode'], string> = {
  voice: 'Voice Mode',
  video: 'Video + Voice',
  text: 'Text-Only Mode',
  multimodal: 'Multimodal (Voice + Visual)',
};

export function SessionAnalyticsCard({
  analytics,
  cloudSynced = false,
  ephemeralOnly = false,
  compact = false,
  onDismiss,
}: SessionAnalyticsCardProps) {
  const { speechMeasurements: sm, transcriptMeasurements: tm, audioMeasurements: am, availability } =
    analytics;

  const totalMs = Math.max(
    1,
    analytics.timestamps.totalDurationSeconds * 1000,
    analytics.timelineSegments.length > 0
      ? analytics.timelineSegments[analytics.timelineSegments.length - 1].endMs
      : 1
  );

  const storageBadge = ephemeralOnly
    ? { tone: 'amber' as const, text: 'Temporary In-Memory (Not Saved)' }
    : cloudSynced
      ? { tone: 'emerald' as const, text: 'Synced to Supabase' }
      : { tone: 'slate' as const, text: 'Saved Locally' };

  return (
    <Card className={`space-y-4 ${compact ? 'p-4' : 'p-5'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[#172335]">
              Session Speech & Conversation Measurements
            </h3>
            <Badge tone="cyan">{MODALITY_LABELS[analytics.interactionMode]}</Badge>
            <Badge tone={storageBadge.tone}>{storageBadge.text}</Badge>
          </div>
          <p className="mt-1 text-xs text-[#657080]">
            Measured acoustics and finalized turn metrics (schema v{analytics.analyticsSchemaVersion}).
            Descriptive data only — no simulated proficiency or confidence scores.
          </p>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg border border-[#E0DCD5] bg-[#F9F7F3] px-2.5 py-1 text-xs font-medium text-[#657080] hover:text-[#172335]"
          >
            Dismiss
          </button>
        )}
      </div>

      {/* Primary Measurement Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Conversation Duration
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {formatSeconds(analytics.timestamps.totalDurationSeconds)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            Muted: {formatSeconds(sm.mutedDurationSeconds)} · Disconnected:{' '}
            {formatSeconds(sm.disconnectedDurationSeconds)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Learner Speaking Time
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {availability.learnerSpeakingDuration === 'available'
              ? formatSeconds(sm.learnerSpeakingSeconds)
              : 'Not applicable'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            {availability.learnerSpeakingDuration === 'available'
              ? `Tutor speaking: ${formatSeconds(sm.tutorSpeakingSeconds)}`
              : availabilityLabel(availability.learnerSpeakingDuration)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Speaking Rate
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {tm.speakingRateWpm !== null ? `${tm.speakingRateWpm} WPM` : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            {tm.speakingRateNote
              ? tm.speakingRateNote
              : tm.learnerWordCount !== null
                ? `${tm.learnerWordCount} finalized learner words`
                : availabilityLabel(availability.speakingRateWpm)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Conversation Turns
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {sm.learnerTurns} learner / {sm.tutorTurns} tutor
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            Tutor response latency: {formatMs(sm.tutorResponseLatencyAvgMs)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Meaningful Pauses
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {sm.meaningfulPauseCount !== null ? `${sm.meaningfulPauseCount}` : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            {sm.meaningfulPauseCount === null
              ? availabilityLabel(availability.pauses)
              : sm.averagePauseDurationSeconds !== null
                ? `Avg ${sm.averagePauseDurationSeconds}s${
                    sm.pauseFrequencyPerSpeakingMinute !== null
                      ? ` · ${sm.pauseFrequencyPerSpeakingMinute}/min`
                      : ''
                  }`
                : 'No pauses ≥ 0.4s inside learner turns'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Vocal Pitch Variation
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {am.pitchMeanHz !== null ? `${am.pitchMeanHz} Hz` : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            {am.pitchMeanHz !== null
              ? `Median ${am.pitchMedianHz} Hz · SD ${am.pitchStdDevHz} Hz · Range ${am.pitchRangeHz} Hz (${am.validVoicedFrameCount} frames)`
              : availabilityLabel(availability.pitch)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5 sm:col-span-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#657080]">
            Hesitation & Filler Candidates (Transcript)
          </p>
          <p className="mt-1 font-editorial text-xl font-semibold text-[#172335]">
            {tm.definiteFillerCount ?? 0} hesitation sounds · {tm.uncertainFillerCount ?? 0}{' '}
            context-dependent
          </p>
          <p className="mt-0.5 text-[11px] text-[#657080]">
            {tm.fillerCandidates.length > 0
              ? tm.fillerCandidates
                  .slice(0, 6)
                  .map((f) => `${f.token} (${f.count}, ${f.category === 'definite' ? 'hesitation' : 'context'})`)
                  .join(' · ')
              : 'No filler candidates flagged in finalized learner transcripts.'}
          </p>
        </div>
      </div>

      {/* Accessible Speaking Activity Timeline */}
      {analytics.timelineSegments.length > 0 && (
        <div
          role="region"
          aria-label="Speaking activity timeline"
          className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#172335]">Speaking Activity Timeline</span>
            <span className="text-[11px] text-[#657080]">
              0.0s → {analytics.timestamps.totalDurationSeconds.toFixed(1)}s
            </span>
          </div>

          <div
            className="flex h-5 w-full overflow-hidden rounded-lg border border-[#E0DCD5] bg-[#FFFFFF]"
            role="list"
            aria-label="Chronological speaking, pause, and mute intervals"
          >
            {analytics.timelineSegments.map((seg, idx) => {
              const widthPct = Math.max(0.8, ((seg.endMs - seg.startMs) / totalMs) * 100);
              const style = TIMELINE_STYLE[seg.role];
              return (
                <div
                  key={`${seg.role}-${seg.startMs}-${idx}`}
                  role="listitem"
                  tabIndex={0}
                  style={{ width: `${widthPct}%` }}
                  title={`${seg.label}: ${(seg.startMs / 1000).toFixed(1)}s – ${(seg.endMs / 1000).toFixed(1)}s`}
                  aria-label={`${seg.label} from ${(seg.startMs / 1000).toFixed(1)} seconds to ${(seg.endMs / 1000).toFixed(1)} seconds`}
                  className={`${style.bg} h-full border-r border-white/40 transition-opacity focus:outline-none focus:ring-2 focus:ring-[#007D80]`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#657080]">
            {(['learner', 'tutor', 'pause', 'muted', 'disconnected'] as TimelineRole[]).map((role) => (
              <span key={role} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-xs ${TIMELINE_STYLE[role].bg}`} />
                {TIMELINE_STYLE[role].label}
              </span>
            ))}
          </div>

          <details className="text-[11px] text-[#657080]">
            <summary className="cursor-pointer font-medium text-[#007D80] hover:underline">
              Accessible timeline breakdown ({analytics.timelineSegments.length} intervals)
            </summary>
            <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto pr-1">
              {analytics.timelineSegments.map((seg, idx) => (
                <li key={`${seg.startMs}-${idx}`}>
                  {(seg.startMs / 1000).toFixed(1)}s – {(seg.endMs / 1000).toFixed(1)}s:{' '}
                  <strong className="text-[#172335]">{seg.label}</strong> (
                  {((seg.endMs - seg.startMs) / 1000).toFixed(1)}s)
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {/* Honest Explanations & Data Quality Notes */}
      <details className="rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#657080]">
        <summary className="cursor-pointer font-medium text-[#172335]">
          What each measurement means & limitations
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-4 leading-relaxed">
          <li>
            <strong>Learner Speaking Time vs Conversation Duration:</strong> Speaking time counts only
            active unmuted voice activity above adaptive ambient noise; tutor playback, mute, and
            disconnections are tracked separately.
          </li>
          <li>
            <strong>Meaningful Pauses:</strong> Silences ≥ 0.4s between learner speech bursts inside a
            turn. Listening to the tutor or muted/disconnected periods are never counted as hesitation.
          </li>
          <li>
            <strong>Speaking Rate (WPM):</strong> Finalized learner words divided by learner speaking
            minutes. Marked unavailable or approximate when speech is brief (&lt; 3s) or non-Latin.
          </li>
          <li>
            <strong>Vocal Pitch (YIN F0):</strong> Estimated locally on voiced learner frames only (no
            raw audio stored). Reflects acoustic frequency variation, never emotion or speaking quality.
          </li>
          <li>
            <strong>Hesitation Candidates:</strong> Separates hesitation sounds (um, uh, erm) from
            context-dependent conversational words (like, actually, you know).
          </li>
        </ul>
        {analytics.dataQuality.notes.length > 0 && (
          <div className="mt-2 border-t border-[#E0DCD5] pt-2 text-[11px] text-[#94580A]">
            <strong>Session notes:</strong> {analytics.dataQuality.notes.join(' ')}
          </div>
        )}
      </details>
    </Card>
  );
}
