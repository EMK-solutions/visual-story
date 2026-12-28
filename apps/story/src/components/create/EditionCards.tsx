'use client';

import { useEffect, useRef, useState } from 'react';
import { MAX_EDITIONS, type EditionSummary } from '@/lib/story-editions';
import { activeEditions, editionStanding, ownLookWords } from './edition-words';
import { NewEditionForm } from './NewEditionForm';
import { TEXT_BUTTON } from './option-card';
import { sceneCard } from './scene-card';
import { SHAPE_WORDS } from './shape-words';
import { ShapeOutline } from './ShapeOutline';
import type { EditionActions } from './use-editions';
import type { WorkspaceEditions } from './use-workspace-editions';

export interface EditionCardsProps extends WorkspaceEditions {
  /** The one that is open. */
  editionId: string;
}

/** Longer than the autosave waits, so one change is counted once. */
const COUNT_DELAY_MS = 1_200;

/** Asks how the variants stand: at once, and again a moment after the open one or the shared look changed. */
function useStandingNow(look: EditionActions['look'], changes: string): void {
  const isFirst = useRef(true);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      void look();
      return;
    }
    const timer = setTimeout(() => void look(), COUNT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [look, changes]);
}

function Card({ edition, isOpen, isOff, editions, actions }: { edition: EditionSummary; isOpen: boolean; isOff: boolean; editions: readonly EditionSummary[]; actions: EditionActions }) {
  const own = ownLookWords(edition, editions);
  const source = editions.find(({ id }) => id === edition.adaptedFrom);
  const standing = editionStanding(edition, actions.standings?.get(edition.id));
  return (
    <button
      type="button"
      aria-current={isOpen ? 'true' : undefined}
      disabled={!isOpen && isOff}
      onClick={() => (isOpen ? undefined : void actions.open(edition.id))}
      className={`flex h-full w-full items-center gap-3 px-3 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-50 ${sceneCard(isOpen)}`}
    >
      <ShapeOutline shape={edition.shape} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold wrap-anywhere text-slate-900">{edition.name}</span>
        <span className="block text-[13px] text-slate-600">{[SHAPE_WORDS[edition.shape].title, standing].filter(Boolean).join(' · ')}</span>
        {source === undefined ? null : <span className="block text-[13px] wrap-anywhere text-slate-600">{`Same content as ${source.name}`}</span>}
        {own === null ? null : <span className="block text-[13px] wrap-anywhere text-slate-600">{own}</span>}
      </span>
    </button>
  );
}

/** The variants of a story on the Brief: one click opens one and shows its format and look. */
export function EditionCards({ editions, editionId, actions, blocked }: EditionCardsProps) {
  const [isAdding, setAdding] = useState(false);
  const active = activeEditions(editions);
  const current = editions.find(({ id }) => id === editionId);
  useStandingNow(actions.look, JSON.stringify([current?.look, current?.shape, current?.keyFramesId]));
  if (current === undefined) return null;
  const isOff = blocked !== null || actions.isBusy;
  return (
    <section aria-label="Variants of this story" className="flex flex-col gap-2.5">
      <div className="flex min-h-[34px] flex-wrap items-center gap-x-3">
        <h2 className="flex-1 text-base font-semibold text-slate-900">Variants</h2>
        {isAdding || editions.length >= MAX_EDITIONS ? null : (
          <button type="button" disabled={isOff} onClick={() => setAdding(true)} className={`${TEXT_BUTTON} disabled:opacity-50`}>
            New variant
          </button>
        )}
      </div>
      {actions.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {actions.message}
        </p>
      )}
      {blocked === null ? null : <p className="text-sm text-slate-700">{blocked}</p>}
      <ul aria-label="Variants to open" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {active.map((edition) => (
          <li key={edition.id}>
            <Card edition={edition} isOpen={edition.id === editionId} isOff={isOff} editions={editions} actions={actions} />
          </li>
        ))}
      </ul>
      {isAdding ? (
        <div className="max-w-md rounded-lg border border-slate-300 bg-white p-4">
          <NewEditionForm editions={editions} from={current} isBusy={isOff} onCreate={(edition) => void actions.create(edition)} onCancel={() => setAdding(false)} />
        </div>
      ) : null}
    </section>
  );
}
