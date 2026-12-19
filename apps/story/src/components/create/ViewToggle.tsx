'use client';

export type BoardLayout = 'sheet' | 'grid';

const LAYOUTS: { id: BoardLayout; label: string }[] = [
  { id: 'sheet', label: 'Sheet' },
  { id: 'grid', label: 'Grid' },
];

/** Sheet or grid of the key frames. */
export function ViewToggle({ layout, onChange }: { layout: BoardLayout; onChange: (layout: BoardLayout) => void }) {
  return (
    <div role="group" aria-label="View" className="inline-flex overflow-hidden rounded-md border border-slate-300">
      {LAYOUTS.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={layout === id} onClick={() => onChange(id)} className={`px-3 py-1 text-xs ${layout === id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
