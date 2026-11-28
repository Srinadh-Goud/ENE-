import { useState } from 'react';
import { SessionAnalyticsCard } from '../components/analytics/SessionAnalyticsCard.tsx';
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
} from '../components/ui/Primitives.tsx';
import type { RecordedSession } from '../storage/learnerMemory.ts';

interface HistoryPageProps {
  sessions: RecordedSession[];
  analyzingIds?: Record<string, boolean>;
  onAnalyzeSession?: (session: RecordedSession) => void;
  onSaveVocabWord?: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number], sessionId: string) => void;
  onDeleteSession: (id: string) => void;
  onClearAll: () => void;
  onStartLiveCall: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HistoryPage({
  sessions,
  analyzingIds = {},
  onAnalyzeSession,
  onSaveVocabWord,
  onDeleteSession,
  onClearAll,
  onStartLiveCall,
}: HistoryPageProps) {
  const [expandedId, setExpandedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Conversation History"
        subtitle="Genuine voice and text sessions recorded locally when your calls finish."
        action={
          sessions.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => setConfirmClearAll(true)}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear History
            </Button>
          ) : undefined
        }
      />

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
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => {
            const isOpen = expandedId === session.id;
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
                      </p>
                      <p className="text-xs text-[#657080]">
                        {new Date(session.startedAt).toLocaleString()} · Duration{' '}
                        <span className="font-mono text-[#172335]">
                          {formatDuration(session.durationSeconds)}
                        </span>{' '}
                        · {session.transcripts.length} turns
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2">
                    <Badge tone={session.status === 'error' ? 'rose' : 'emerald'}>
                      {session.status === 'error' ? 'Ended with Error' : 'Completed'}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete session from ${session.startedAt}`}
                      onClick={() => onDeleteSession(session.id)}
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
                    {session.transcripts.length === 0 ? (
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
        title="Delete all conversation history?"
        description="This permanently removes all locally saved session records and transcripts from this browser."
        confirmLabel="Delete All"
        onConfirm={() => {
          onClearAll();
          setConfirmClearAll(false);
        }}
        onCancel={() => setConfirmClearAll(false)}
      />
    </div>
  );
}
