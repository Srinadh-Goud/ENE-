import type { ConversationState } from '../../types/voice.ts';

const STATE_CONFIG: Record<
  ConversationState,
  { label: string; style: string; dot: string }
> = {
  IDLE: {
    label: 'Ready to start',
    style: 'border-[#E0DCD5] bg-[#F5F2EC] text-[#4E5968]',
    dot: 'bg-[#8A94A3]',
  },
  CONNECTING: {
    label: 'Connecting...',
    style: 'border-[#F2D59F] bg-[#FEF8EC] text-[#94580A]',
    dot: 'bg-[#D99B26] animate-pulse',
  },
  READY: {
    label: 'Session Ready',
    style: 'border-[#B8DFE0] bg-[#E6F3F3] text-[#005D60]',
    dot: 'bg-[#007D80]',
  },
  GREETING: {
    label: 'Tutor Greeting',
    style: 'border-[#B8DFE0] bg-[#E6F3F3] text-[#005D60]',
    dot: 'bg-[#007D80] animate-pulse',
  },
  LISTENING: {
    label: 'Listening',
    style: 'border-[#BBE5CE] bg-[#ECF8F1] text-[#15693F]',
    dot: 'bg-[#15803D] animate-pulse',
  },
  THINKING: {
    label: 'Thinking',
    style: 'border-[#DDD6EE] bg-[#F4F1FA] text-[#55417A]',
    dot: 'bg-[#6D4EA3] animate-pulse',
  },
  SPEAKING: {
    label: 'Tutor Speaking',
    style: 'border-[#B8DFE0] bg-[#E6F3F3] text-[#005D60]',
    dot: 'bg-[#007D80] animate-pulse',
  },
  INTERRUPTED: {
    label: 'Interrupted',
    style: 'border-[#F2D59F] bg-[#FEF8EC] text-[#94580A]',
    dot: 'bg-[#D99B26]',
  },
  ERROR: {
    label: 'Error',
    style: 'border-[#F3C2C7] bg-[#FDF1F2] text-[#A42534]',
    dot: 'bg-[#C83746]',
  },
  ENDED: {
    label: 'Call Ended',
    style: 'border-[#E0DCD5] bg-[#F5F2EC] text-[#4E5968]',
    dot: 'bg-[#8A94A3]',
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
