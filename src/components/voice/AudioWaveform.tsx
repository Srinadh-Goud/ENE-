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
 * Remains completely flat when silent, muted, or idle (no random fake motion).
 */
export function AudioWaveform({
  level,
  active,
  muted = false,
  label,
  accent = 'cyan',
  barCount = 18,
}: AudioWaveformProps) {
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: barCount }, () => 0));

  useEffect(() => {
    const clamped = !active || muted ? 0 : Math.min(1, Math.max(0, level * 3.2));
    setBars((prev) => [...prev.slice(1), clamped]);
  }, [level, active, muted, barCount]);

  const barColor =
    muted
      ? 'bg-amber-500/40'
      : accent === 'emerald'
        ? 'bg-emerald-400'
        : 'bg-cyan-400';

  const percent = !active || muted ? 0 : Math.min(100, Math.round(level * 320));

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">
          {label} {muted ? '(Muted)' : !active ? '(Idle)' : ''}
        </span>
        <span className="font-mono text-[11px] text-slate-400">{percent}%</span>
      </div>
      <div className="flex h-8 items-end gap-1" aria-hidden="true">
        {bars.map((val, idx) => {
          const heightPx = Math.max(3, Math.round(val * 30));
          return (
            <div
              key={idx}
              className={`flex-1 rounded-full transition-all duration-75 ${val > 0.02 ? barColor : 'bg-slate-800'}`}
              style={{ height: `${heightPx}px` }}
            />
          );
        })}
      </div>
    </div>
  );
}
