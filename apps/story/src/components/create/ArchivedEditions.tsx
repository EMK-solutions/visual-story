'use client';

import type { EditionSummary } from '@/lib/story-editions';
import { editionLook } from './edition-words';
import { PAGE_BUTTON } from './page-field';
import type { EditionActions } from './use-editions';

export interface ArchivedEditionsProps {
  /** All variants. */
  editions: readonly EditionSummary[];
  archived: readonly EditionSummary[];
  actions: EditionActions;
}

/** The archived variants, folded, each with the way back. */
export function ArchivedEditions({ editions, archived, actions }: ArchivedEditionsProps) {
  return (
    <details className="text-sm text-slate-700">
      <summary className="w-fit cursor-pointer">{`Archived (${archived.length})`}</summary>
      <ul aria-label="Archived variants" className="mt-1 space-y-1">
        {archived.map((edition) => (
          <li key={edition.id} className="flex items-center justify-between gap-3 pl-3">
            <span className="min-w-0 wrap-anywhere">
              {edition.name} <span className="text-xs text-slate-600">{editionLook(edition, editions)}</span>
            </span>
            <button type="button" disabled={actions.isBusy} aria-label={`Bring back ${edition.name}`} onClick={() => void actions.bringBack(edition.id)} className={`${PAGE_BUTTON} shrink-0`}>
              Bring back
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
