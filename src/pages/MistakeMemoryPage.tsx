import { useState } from 'react';
import { BrainIcon, TrashIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  SectionHeader,
} from '../components/ui/Primitives.tsx';
import type {
  AdaptiveTutorMemorySummary,
  MistakeMemoryItem,
} from '../learning/types.ts';

interface MistakeMemoryPageProps {
  mistakes: MistakeMemoryItem[];
  educationalMemoryConsent: boolean;
  transcriptConsent: boolean;
  adaptiveTutorMemory: AdaptiveTutorMemorySummary | null;
  onPracticeTopic: (topicId: string) => void;
  onRemoveMistake: (mistakeId: string) => void;
  onClearMistakes: () => void;
  onToggleMemoryConsent: (enabled: boolean) => void;
}

const STATUS_BADGE: Record<
  MistakeMemoryItem['status'],
  { tone: 'slate' | 'amber' | 'cyan' | 'emerald'; label: string }
> = {
  isolated: { tone: 'slate', label: 'Isolated Observation' },
  recurring: { tone: 'amber', label: 'Recurring Focus' },
  improving: { tone: 'cyan', label: 'Improving' },
  stabilized: { tone: 'emerald', label: 'Practiced & Stabilized' },
};

export function MistakeMemoryPage({
  mistakes,
  educationalMemoryConsent,
  transcriptConsent,
  adaptiveTutorMemory,
  onPracticeTopic,
  onRemoveMistake,
  onClearMistakes,
  onToggleMemoryConsent,
}: MistakeMemoryPageProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Intelligent Mistake Memory"
        subtitle="Patterns grouped from genuine Phase E2 grammar observations—optional phrasing refinements are never logged as errors."
        action={
          mistakes.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => setConfirmClear(true)}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear Mistake Memory
            </Button>
          ) : undefined
        }
      />

      {/* Transparent Adaptive Tutor Memory Control */}
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#172335]">
              What ENE Tutor Remembers for Future Conversations
            </h2>
            <p className="text-xs text-[#657080]">
              Only a concise summary is loaded at the start of a new voice call—never full past transcripts.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#172335]">
            <input
              type="checkbox"
              checked={educationalMemoryConsent}
              onChange={(e) => onToggleMemoryConsent(e.target.checked)}
              className="h-4 w-4 accent-[#007D80]"
            />
            Adaptive Memory {educationalMemoryConsent ? 'Enabled' : 'Disabled'}
          </label>
        </div>

        {!educationalMemoryConsent ? (
          <div className="rounded-xl border border-[#F2D59F] bg-[#FEF8EC] px-4 py-3 text-xs text-[#94580A]">
            Adaptive educational memory is currently turned off. Future live tutor calls will not receive stored grammar focus areas or vocabulary lists.
          </div>
        ) : !adaptiveTutorMemory ? (
          <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-4 py-3 text-xs text-[#657080]">
            No educational memory summary active yet. Speak with your tutor or save vocabulary to build personalized focus notes.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3">
              <p className="font-semibold text-[#172335]">Focus Grammar Concepts</p>
              <p className="mt-1 text-[#657080]">
                {adaptiveTutorMemory.focusGrammarAreas.length > 0
                  ? adaptiveTutorMemory.focusGrammarAreas.join(', ')
                  : 'None active'}
              </p>
            </div>
            <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3">
              <p className="font-semibold text-[#172335]">Practiced Vocabulary</p>
              <p className="mt-1 text-[#657080]">
                {adaptiveTutorMemory.practiceVocabulary.length > 0
                  ? adaptiveTutorMemory.practiceVocabulary.join(', ')
                  : 'None active'}
              </p>
            </div>
            <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3">
              <p className="font-semibold text-[#172335]">Recent Improvements</p>
              <p className="mt-1 text-[#657080]">
                {adaptiveTutorMemory.recentImprovements.length > 0
                  ? adaptiveTutorMemory.recentImprovements.join(', ')
                  : 'Keep practicing to unlock'}
              </p>
            </div>
          </div>
        )}
      </Card>

      {mistakes.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<BrainIcon className="h-5 w-5" />}
            title="No recorded grammar mistake patterns yet"
            description="Repeated grammar concepts observed across completed Phase E2 session reviews appear here with occurrence counts, examples, and targeted practice."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {mistakes.map((m) => {
            const st = STATUS_BADGE[m.status] || STATUS_BADGE.isolated;
            return (
              <Card key={m.id} className="space-y-3 p-5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-editorial text-base font-semibold text-[#172335]">
                        {m.grammarConcept}
                      </h3>
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <Badge tone="slate">{m.occurrenceCount} observation(s)</Badge>
                    </div>
                    <p className="mt-1 text-[#657080]">
                      First observed: {new Date(m.firstObservedAt).toLocaleDateString()} · Latest:{' '}
                      {new Date(m.lastObservedAt).toLocaleDateString()} · Across{' '}
                      {m.sourceSessionIds.length} session(s) · Practice attempts:{' '}
                      {m.practiceAttempts} ({m.successfulCorrections} successful)
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => onPracticeTopic(m.topicId)}>
                      Practice in Grammar Studio
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${m.grammarConcept}`}
                      onClick={() => onRemoveMistake(m.id)}
                    >
                      <TrashIcon className="h-4 w-4 text-[#657080] hover:text-[#C83746]" />
                    </Button>
                  </div>
                </div>

                {transcriptConsent && m.examples.length > 0 ? (
                  <div className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#657080]">
                      Representative Examples
                    </p>
                    {m.examples.slice(0, 2).map((ex, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <p className="text-[#A42534]">“{ex.originalSentence}”</p>
                        <p className="font-medium text-[#15693F]">→ “{ex.correctedSentence}”</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#657080]">
                    Example sentences are omitted when transcript storage consent is disabled.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Clear all mistake memory?"
        description="This deletes observed recurring grammar concepts and practice attempt history. Future conversations will start fresh without these focus notes."
        confirmLabel="Clear Mistake Memory"
        onConfirm={() => {
          onClearMistakes();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
