import { useMemo, useState } from 'react';
import {
  buildSessionReport,
  isTimestampInBounds,
  resolveDateRangeBounds,
  type DateRangePresetId,
} from '../../shared/learnerAnalytics.mjs';
import type { LearnerProfile } from '../../shared/personalization.mjs';
import { SessionAnalyticsCard } from '../components/analytics/SessionAnalyticsCard.tsx';
import { SessionReportView } from '../components/analytics/SessionReportView.tsx';
import { SessionFeedbackCard } from '../components/feedback/SessionFeedbackCard.tsx';
import type { SessionFeedbackRecord } from '../feedback/types.ts';
import { HistoryIcon, PhoneIcon, TrashIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  SectionHeader,
  SelectInput,
  TextInput,
} from '../components/ui/Primitives.tsx';
import type { RecordedSession } from '../storage/learnerMemory.ts';
import type { AppRoute } from '../types/navigation.ts';

interface HistoryPageProps {
  sessions: RecordedSession[];
  profile?: LearnerProfile;
  consent?: {
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    feedbackConsent: boolean;
  };
  analyzingIds?: Record<string, boolean>;
  onAnalyzeSession?: (session: RecordedSession) => void;
  onSaveVocabWord?: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number], sessionId: string) => void;
  onDeleteSession: (id: string) => void;
  onClearAll: () => void;
  onStartLiveCall: () => void;
  onNavigate?: (route: AppRoute, topicId?: string) => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HistoryPage({
  sessions,
  profile,
  consent = { transcriptConsent: true, analyticsConsent: true, feedbackConsent: true },
  analyzingIds = {},
  onAnalyzeSession,
  onSaveVocabWord,
  onDeleteSession,
  onClearAll,
  onStartLiveCall,
  onNavigate,
}: HistoryPageProps) {
  const [expandedId, setExpandedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [reportSessionId, setReportSessionId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [modalityFilter, setModalityFilter] = useState<string>('all');
  const [feedbackFilter, setFeedbackFilter] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<DateRangePresetId>('all');

  const filteredSessions = useMemo(() => {
    const bounds = resolveDateRangeBounds({ preset: datePreset });
    const q = searchQuery.trim().toLowerCase();

    return sessions.filter((s) => {
      if (!isTimestampInBounds(s.startedAt, bounds)) return false;
      const mode = s.analytics?.interactionMode || 'unknown';
      if (modalityFilter !== 'all' && mode !== modalityFilter) return false;
      const hasFeedback = Boolean(s.feedback && s.feedback.analysisStatus === 'completed');
      if (feedbackFilter === 'with_feedback' && !hasFeedback) return false;
      if (feedbackFilter === 'without_feedback' && hasFeedback) return false;
      if (!q) return true;
      const scenario = (s.roleplayContext?.scenarioTitle || s.feedback?.scenarioLabel || '').toLowerCase();
      return (
        s.tutorName.toLowerCase().includes(q) ||
        scenario.includes(q) ||
        mode.toLowerCase().includes(q)
      );
    });
  }, [sessions, searchQuery, modalityFilter, feedbackFilter, datePreset]);

  const activeReportSession = useMemo(
    () => (reportSessionId ? sessions.find((s) => s.id === reportSessionId) ?? null : null),
    [sessions, reportSessionId]
  );

  const fullReportBundle = useMemo(() => {
    if (!activeReportSession) return null;
    return buildSessionReport({
      session: activeReportSession,
      profile,
      consent,
    });
  }, [activeReportSession, profile, consent]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Conversation History & Reports"
        subtitle="Inspect completed voice, video, roleplay, and text sessions or open a complete Session Report."
        action={
          sessions.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => setConfirmClearAll(true)}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear History
            </Button>
          ) : undefined
        }
      />

      {fullReportBundle && (
        <SessionReportView
          report={fullReportBundle}
          onClose={() => setReportSessionId(null)}
          onSaveVocabWord={onSaveVocabWord}
          onNavigate={onNavigate}
        />
      )}

      {sessions.length > 0 && (
        <Card className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <TextInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tutor, scenario..."
            maxLength={60}
          />
          <SelectInput value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)}>
            <option value="all">All Modalities</option>
            <option value="voice">Voice</option>
            <option value="video">Video</option>
            <option value="text">Text</option>
            <option value="multimodal">Multimodal</option>
          </SelectInput>
          <SelectInput value={feedbackFilter} onChange={(e) => setFeedbackFilter(e.target.value)}>
            <option value="all">All Feedback Statuses</option>
            <option value="with_feedback">With Educational Feedback</option>
            <option value="without_feedback">Without Feedback Yet</option>
          </SelectInput>
          <SelectInput
            value={datePreset}
            onChange={(e) => setDatePreset(e.target.value as DateRangePresetId)}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="last7">Last 7 Days</option>
            <option value="last30">Last 30 Days</option>
          </SelectInput>
        </Card>
      )}

      {sessions.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<HistoryIcon className="h-5 w-5" />}
            title="No saved conversations yet"
            description="Complete a conversation in the Live Companion room to inspect its date, tutor, duration, and transcript here."
            action={
              <Button onClick={onStartLiveCall}>
                <PhoneIcon className="h-4 w-4" />
                Start Conversation
              </Button>
            }
          />
        </Card>
      ) : filteredSessions.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<HistoryIcon className="h-5 w-5" />}
            title="No sessions match these filters"
            description="Try widening your date preset or clearing the search term."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((session) => {
            const isOpen = expandedId === session.id;
            const scenarioTitle =
              session.roleplayContext?.scenarioTitle || session.feedback?.scenarioLabel || null;
            return (
              <Card key={session.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : session.id)}
                    className="flex flex-1 flex-wrap items-center gap-3 text-left"
                  >
                    <span className="text-[#657080]">{isOpen ? '▾' : '▸'}</span>
                    <div>
                      <p className="text-sm font-semibold text-[#172335]">
                        Session with {session.tutorName}
                        {scenarioTitle ? ` · ${scenarioTitle}` : ''}
                      </p>
                      <p className="text-xs text-[#657080]">
                        {new Date(session.startedAt).toLocaleString()} · Duration{' '}
                        <span className="font-mono text-[#172335]">
                          {formatDuration(session.durationSeconds)}
                        </span>{' '}
                        · {session.analytics?.interactionMode || 'voice'} · {session.transcripts.length} turns
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setReportSessionId(session.id)}
                    >
                      Open Report
                    </Button>
                    <Badge tone={session.status === 'error' ? 'rose' : 'emerald'}>
                      {session.status === 'error' ? 'Ended with Error' : 'Completed'}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete session from ${session.startedAt}`}
                      onClick={() => {
                        if (reportSessionId === session.id) setReportSessionId(null);
                        onDeleteSession(session.id);
                      }}
                    >
                      <TrashIcon className="h-4 w-4 text-[#657080] hover:text-[#C83746]" />
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <div className="space-y-4 border-t border-[#E0DCD5] bg-[#F9F7F3] px-5 py-4">
                    {session.analytics && (
                      <SessionAnalyticsCard
                        analytics={session.analytics}
                        cloudSynced={session.analyticsCloudSynced}
                        compact
                      />
                    )}
                    <SessionFeedbackCard
                      feedback={session.feedback ?? null}
                      loading={Boolean(analyzingIds[session.id])}
                      cloudSynced={Boolean(session.feedbackCloudSynced)}
                      canAnalyze={session.transcripts.some((t) => t.role === 'user')}
                      onRetry={onAnalyzeSession ? () => onAnalyzeSession(session) : undefined}
                      onSaveVocabWord={
                        onSaveVocabWord ? (v) => onSaveVocabWord(v, session.id) : undefined
                      }
                      compact
                    />
                    {!consent.transcriptConsent ? (
                      <p className="text-xs text-[#657080]">
                        Transcript display/storage is turned off in Settings consent controls.
                      </p>
                    ) : session.transcripts.length === 0 ? (
                      <p className="text-xs text-[#657080]">
                        No speech transcription lines were captured in this session.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {session.transcripts.map((entry) => (
                          <div key={entry.id} className="text-sm">
                            <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-[#657080]">
                              {entry.role === 'user' ? 'You' : session.tutorName}:
                            </span>
                            <span className="text-[#172335]">{entry.text}</span>
                            {entry.interrupted && (
                              <span className="ml-2 text-xs text-[#94580A]">(interrupted)</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all saved conversation history?"
        description="This permanently removes your saved conversation logs from this workspace."
        confirmLabel="Clear All"
        onConfirm={() => {
          setReportSessionId(null);
          onClearAll();
          setConfirmClearAll(false);
        }}
        onCancel={() => setConfirmClearAll(false)}
      />
    </div>
  );
}
