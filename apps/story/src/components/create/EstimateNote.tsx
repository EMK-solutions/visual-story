'use client';

import { estimateWords, type ModeEstimate } from '@/lib/storyboard-estimate';

/** An estimate on its way, failed, or there; `estimate` null: there is nothing to say. */
export type EstimateView = { status: 'loading' } | { status: 'failed'; message: string } | { status: 'ready'; estimate: ModeEstimate | null };

export interface EstimateNoteProps {
  estimate: EstimateView;
}

const LINE = 'text-sm text-slate-600';

/** About how long a create action takes and what it costs; the most it can be, and where the numbers come from, on request. */
export function EstimateNote({ estimate }: EstimateNoteProps) {
  if (estimate.status === 'loading') return <p className={LINE}>Estimating…</p>;
  if (estimate.status === 'failed') return <p className={LINE}>{estimate.message}</p>;
  if (estimate.estimate === null) return null;
  const { short, more } = estimateWords(estimate.estimate);
  return (
    <div className="flex flex-col gap-1">
      <p className={LINE}>{short}</p>
      {more.length === 0 ? null : (
        <details className="text-[13px] text-slate-600">
          <summary className="w-fit cursor-pointer">About this estimate</summary>
          {more.map((line) => (
            <p key={line} className="mt-1">
              {line}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
