import { useEffect, useState } from 'react';

interface AudioWaveformProps {
  level: number;
  active: boolean;
  muted?: boolean;
  label: string;
  accent?: 'emerald' | 'cyan';
  barCount?: number;
}

/**
 * Genuine audio-energy bar visualizer driven strictly by live RMS measurements.
 * Remains completely flat when silent, muted, or idle.
 */
export function AudioWaveform({
  level,
  active,
  muted = false,
  label,
  accent = 'cyan',
  barCount = 16,
}: AudioWaveformProps) {
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: barCount }, () => 0));

  useEffect(() => {
    const clamped = !active || muted ? 0 : Math.min(1, Math.max(0, level * 3.2));
    setBars((prev) => [...prev.slice(1), clamped]);
  }, [level, active, muted, barCount]);

  const barColor =
    muted
      ? 'bg-[#D99B26]'
      : accent === 'emerald'
        ? 'bg-[#15803D]'
        : 'bg-[#007D80]';

  const percent = !active || muted ? 0 : Math.min(100, Math.round(level * 320));

  return (
    <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-3.5 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-[#172335]">
          {label} {muted ? '(Muted)' : !active ? '(Idle)' : ''}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-[#657080]">{percent}%</span>
      </div>
      <div className="flex h-7 items-end gap-1" aria-hidden="true">
        {bars.map((val, idx) => {
          const heightPx = Math.max(3, Math.round(val * 26));
          return (
            <div
              key={idx}
              className={`flex-1 rounded-full transition-all duration-75 ${val > 0.02 ? barColor : 'bg-[#E0DCD5]'}`}
              style={{ height: `${heightPx}px` }}
            />
          );
        })}
      </div>
    </div>
  );
}
