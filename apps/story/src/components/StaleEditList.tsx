'use client';

import type { TextEditsState } from './use-text-edits';

/** The saved edits whose stored words changed under them: kept, never applied; the author discards them (TM P7). */
export function StaleEditList({ edits }: { edits: Pick<TextEditsState, 'stale' | 'discardStale'> }) {
  const { stale, discardStale } = edits;
  if (stale.length === 0) return null;
  const n = stale.length;
  return (
    <details data-testid="stale-edits" className="text-slate-700">
      <summary className="cursor-pointer">{`${n} saved ${n === 1 ? 'edit no longer matches' : 'edits no longer match'} the stored story`}</summary>
      <ul className="ml-4 list-disc">
        {stale.map((item) => (
          <li key={item.key}>
            {`${item.label}: the stored words were "${item.edit.from}", now ${item.now === null ? 'gone' : `"${item.now}"`}; yours: "${item.edit.to}"`}{' '}
            <button type="button" onClick={() => discardStale(item.key)} className="rounded border border-slate-300 px-1.5 text-xs">
              Discard
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => discardStale()} className="mt-1 rounded border border-slate-300 px-1.5 text-xs">
        Discard all of them
      </button>
    </details>
  );
}
