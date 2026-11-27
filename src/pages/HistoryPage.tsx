import { useState } from 'react';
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
  onDeleteSession,
  onClearAll,
  onStartLiveCall,
}: HistoryPageProps) {
  const [expandedId, setExpandedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Conversation History"
        subtitle="Genuine voice sessions recorded locally when your calls end. Stored only on your device."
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
            description="Complete a call in the Live Companion room to see its date, tutor, duration, and full transcript here."
            action={
              <Button onClick={onStartLiveCall}>
                <PhoneIcon className="h-4 w-4" />
                Start Live Conversation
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
                    <span className="text-slate-400">{isOpen ? '▾' : '▸'}</span>
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Session with {session.tutorName}
                      </p>
                      <p className="text-xs text-slate-400">
                        {new Date(session.startedAt).toLocaleString()} · Duration{' '}
                        <span className="font-mono text-slate-300">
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
                      <TrashIcon className="h-4 w-4 text-slate-400 hover:text-rose-400" />
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-800/80 bg-slate-950/40 px-5 py-4">
                    {session.transcripts.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No speech transcription lines were captured in this session.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {session.transcripts.map((entry) => (
                          <div key={entry.id} className="text-sm">
                            <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                              {entry.role === 'user' ? 'You' : session.tutorName}:
                            </span>
                            <span className="text-slate-200">{entry.text}</span>
                            {entry.interrupted && (
                              <span className="ml-2 text-xs text-amber-400">(interrupted)</span>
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
