interface LineSeriesPoint {
  label: string;
  value: number | null;
  secondaryLabel?: string;
}

export function SimpleMetricLineChart({
  title,
  unit,
  points,
  emptyLabel = 'Not enough measured sessions yet.',
}: {
  title: string;
  unit: string;
  points: LineSeriesPoint[];
  emptyLabel?: string;
}) {
  const validPoints = points
    .map((p, idx) => ({ ...p, idx }))
    .filter((p): p is LineSeriesPoint & { value: number; idx: number } =>
      typeof p.value === 'number' && Number.isFinite(p.value)
    );

  if (validPoints.length === 0) {
    return (
      <div className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#172335]">{title}</p>
          <span className="text-[11px] text-[#657080]">{unit}</span>
        </div>
        <p className="mt-3 text-xs text-[#657080]">{emptyLabel}</p>
      </div>
    );
  }

  const width = 460;
  const height = 148;
  const padX = 28;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const minVal = Math.min(...validPoints.map((p) => p.value));
  const maxVal = Math.max(...validPoints.map((p) => p.value));
  const span = maxVal - minVal || 1;
  const totalSlots = Math.max(1, points.length - 1);

  const coords = validPoints.map((p) => {
    const x =
      points.length === 1
        ? padX + plotW / 2
        : padX + (p.idx / totalSlots) * plotW;
    const y = padY + plotH - ((p.value - minVal) / span) * plotH;
    return { ...p, x, y };
  });

  // Connect only contiguous valid observations cleanly (never interpolate across missing segments)
  const segments: string[] = [];
  for (let k = 1; k < coords.length; k += 1) {
    if (coords[k].idx === coords[k - 1].idx + 1) {
      segments.push(`M ${coords[k - 1].x.toFixed(1)} ${coords[k - 1].y.toFixed(1)} L ${coords[k].x.toFixed(1)} ${coords[k].y.toFixed(1)}`);
    }
  }

  return (
    <div className="rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#172335]">{title}</p>
          <p className="text-[11px] text-[#657080]">
            {validPoints.length} measured session(s) · Unit: {unit}
          </p>
        </div>
        <span className="font-mono text-xs text-[#005D60]">
          Range: {Math.round(minVal * 10) / 10}–{Math.round(maxVal * 10) / 10} {unit}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label={`${title} across ${validPoints.length} measured sessions (${unit})`}
      >
        <line
          x1={padX}
          y1={padY + plotH}
          x2={padX + plotW}
          y2={padY + plotH}
          stroke="#E0DCD5"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padY}
          x2={padX + plotW}
          y2={padY}
          stroke="#F1EDE6"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        {segments.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="#007D80" strokeWidth="2.2" />
        ))}
        {coords.map((pt) => (
          <g key={pt.idx}>
            <circle cx={pt.x} cy={pt.y} r="4" fill="#007D80" stroke="#FFFFFF" strokeWidth="1.5">
              <title>{`${pt.label}: ${pt.value} ${unit}${pt.secondaryLabel ? ` (${pt.secondaryLabel})` : ''}`}</title>
            </circle>
          </g>
        ))}
      </svg>

      <div className="mt-1 flex items-center justify-between text-[10px] text-[#657080]">
        <span>{coords[0].label}</span>
        <span>{coords[coords.length - 1].label}</span>
      </div>
    </div>
  );
}

export function SimpleHorizontalBarChart({
  title,
  items,
  unit = '',
  emptyLabel = 'No recorded entries in selected range.',
}: {
  title: string;
  items: Array<{ label: string; count: number; detail?: string }>;
  unit?: string;
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-4">
        <p className="text-xs font-semibold text-[#172335]">{title}</p>
        <p className="mt-2 text-xs text-[#657080]">{emptyLabel}</p>
      </div>
    );
  }

  const maxCount = Math.max(1, ...items.map((i) => i.count));

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-4">
      <p className="text-xs font-semibold text-[#172335]">{title}</p>
      <div className="space-y-2">
        {items.map((item) => {
          const pct = Math.max(6, Math.round((item.count / maxCount) * 100));
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[#172335] capitalize">
                  {item.label.replace(/_/g, ' ')}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-[#657080]">
                  {item.count}
                  {unit ? ` ${unit}` : ''}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1EDE6]">
                <div
                  className="h-full rounded-full bg-[#007D80]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
