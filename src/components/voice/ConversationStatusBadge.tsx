import type { ConversationState } from '../../types/voice.ts';

const STATE_CONFIG: Record<
  ConversationState,
  { label: string; style: string; dot: string }
> = {
  IDLE: {
    label: 'Ready to start',
    style: 'border-slate-700/80 bg-slate-900 text-slate-300',
    dot: 'bg-slate-500',
  },
  CONNECTING: {
    label: 'Connecting...',
    style: 'border-amber-500/40 bg-amber-950/60 text-amber-200',
    dot: 'bg-amber-400 animate-pulse',
  },
  READY: {
    label: 'Session Ready',
    style: 'border-sky-500/40 bg-sky-950/60 text-sky-200',
    dot: 'bg-sky-400',
  },
  GREETING: {
    label: 'Tutor Greeting',
    style: 'border-indigo-500/40 bg-indigo-950/60 text-indigo-200',
    dot: 'bg-indigo-400 animate-pulse',
  },
  LISTENING: {
    label: 'Listening',
    style: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200',
    dot: 'bg-emerald-400 animate-pulse',
  },
  THINKING: {
    label: 'Thinking',
    style: 'border-violet-500/40 bg-violet-950/60 text-violet-200',
    dot: 'bg-violet-400 animate-pulse',
  },
  SPEAKING: {
    label: 'Tutor Speaking',
    style: 'border-cyan-500/40 bg-cyan-950/60 text-cyan-200',
    dot: 'bg-cyan-400 animate-pulse',
  },
  INTERRUPTED: {
    label: 'Interrupted',
    style: 'border-orange-500/40 bg-orange-950/60 text-orange-200',
    dot: 'bg-orange-400',
  },
  ERROR: {
    label: 'Error',
    style: 'border-rose-500/40 bg-rose-950/60 text-rose-200',
    dot: 'bg-rose-500',
  },
  ENDED: {
    label: 'Call Ended',
    style: 'border-slate-700/80 bg-slate-900 text-slate-300',
    dot: 'bg-slate-500',
  },
};

export function ConversationStatusBadge({ state }: { state: ConversationState }) {
  const cfg = STATE_CONFIG[state];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${cfg.style}`}
    >
      <span className={`h-2 w-2 rounded-full ${cfg.dot}`} />
      <span>{cfg.label}</span>
    </span>
  );
}
