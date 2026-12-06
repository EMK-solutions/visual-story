'use client';

interface RulerSpan {
  id: string;
  label: string;
  start: number;
  duration: number;
  bridge?: number;
}

/** One timeline. Click anywhere on it to seek. The mark shows the playhead. */
export function StoryRuler({
  label,
  spans,
  time,
  total,
  onSeek,
}: {
  label: string;
  spans: RulerSpan[];
  time: number;
  total: number;
  onSeek: (time: number) => void;
}) {
  const safeTotal = total > 0 ? total : 1;
  const playhead = Math.min(100, Math.max(0, (time / safeTotal) * 100));

  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-[0.625rem] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <button
        type="button"
        aria-label={`${label} timeline`}
        className="relative h-4 min-w-0 flex-1 overflow-hidden rounded-sm bg-muted"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
          onSeek(Math.min(safeTotal, Math.max(0, ratio * safeTotal)));
        }}
      >
        <span className="absolute inset-0 flex">
          {spans.map((span, index) => {
            const width = ((span.duration + (span.bridge ?? 0)) / safeTotal) * 100;
            return (
              <span
                key={span.id}
                title={span.label}
                className={`h-full ${index % 2 === 0 ? 'bg-primary/25' : 'bg-primary/40'}`}
                style={{ width: `${width}%` }}
              />
            );
          })}
        </span>
        <span className="absolute top-0 h-full w-0.5 bg-primary" style={{ left: `calc(${playhead}% - 1px)` }} />
      </button>
    </div>
  );
}
