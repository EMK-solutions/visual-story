'use client';

import { FRAME_FAMILIES, type FrameFamily } from '@/lib/key-frame-types';
import { FAMILY_LABELS, type FrameFilterSet } from './key-frames-view';

interface Props {
  groupBy: FrameFamily;
  onGroupBy: (family: FrameFamily) => void;
  filters: FrameFilterSet;
  facets: Record<FrameFamily, ReadonlyMap<string, number>>;
  onToggle: (family: FrameFamily, value: string) => void;
  unmarkedOnly: boolean;
  onUnmarkedOnly: (value: boolean) => void;
  bestOnly: boolean;
  onBestOnly: (value: boolean) => void;
  onClear: () => void;
}

/** Group by, one row of toggle chips per family, "Best stories only", "Unmarked only" and Clear. */
export function FrameFilters({ groupBy, onGroupBy, filters, facets, onToggle, unmarkedOnly, onUnmarkedOnly, bestOnly, onBestOnly, onClear }: Props) {
  return (
    <div className="flex flex-col gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 font-medium text-slate-700">
          Group by
          <select value={groupBy} className="rounded border border-slate-300 bg-white px-2 py-1" onChange={(event) => onGroupBy(event.target.value as FrameFamily)}>
            {FRAME_FAMILIES.map((family) => (
              <option key={family} value={family}>
                {FAMILY_LABELS[family]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 text-slate-700">
          <input type="checkbox" checked={bestOnly} onChange={(event) => onBestOnly(event.target.checked)} />
          Best stories only
        </label>
        <label className="flex items-center gap-1 text-slate-700">
          <input type="checkbox" checked={unmarkedOnly} onChange={(event) => onUnmarkedOnly(event.target.checked)} />
          Unmarked only
        </label>
        <button type="button" className="rounded px-2 py-1 text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100" onClick={onClear}>
          Clear
        </button>
      </div>
      {FRAME_FAMILIES.map((family) => (
        <div key={family} className="flex flex-wrap items-center gap-1" data-testid={`facet-${family}`}>
          <span className="w-24 shrink-0 text-slate-500">{FAMILY_LABELS[family]}</span>
          {[...facets[family].entries()].map(([value, count]) => {
            const on = filters[family]?.includes(value) ?? false;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                className={`rounded-full px-2 py-0.5 ring-1 ring-slate-300 ${on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`}
                onClick={() => onToggle(family, value)}
              >
                {`${value} (${count})`}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
