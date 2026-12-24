'use client';

import { useEffect, useState } from 'react';
import { MAX_EDITIONS, type EditionSummary } from '@/lib/story-editions';
import { ArchivedEditions } from './ArchivedEditions';
import { activeEditions, editionLook, editionStanding } from './edition-words';
import { NewEditionForm } from './NewEditionForm';
import { TEXT_BUTTON } from './option-card';
import { RenameEditionForm } from './RenameEditionForm';
import { TopBarMenu } from './TopBarMenu';
import type { EditionActions } from './use-editions';

export interface EditionMenuProps {
  editions: readonly EditionSummary[];
  /** The one that is open. */
  editionId: string;
  actions: EditionActions;
  /** Why no other variant can be opened now; null: it can. */
  blocked: string | null;
  /** The author came here from another variant: the focus goes to the button. */
  takesFocus?: boolean;
}

interface BoxProps extends EditionMenuProps {
  current: EditionSummary;
  active: readonly EditionSummary[];
  close: () => void;
}

const FULL = `A storyboard holds at most ${MAX_EDITIONS} variants, archived ones included.`;

/** The variants to open, the open one marked. */
function EditionList({ editions, active, current, actions, blocked, close }: BoxProps) {
  return (
    <ul aria-label="Variants" className="space-y-1">
      {active.map((edition) => {
        const isOpen = edition.id === current.id;
        return (
          <li key={edition.id}>
            <button
              type="button"
              aria-current={isOpen ? 'true' : undefined}
              disabled={!isOpen && (blocked !== null || actions.isBusy)}
              onClick={() => (isOpen ? close() : void actions.open(edition.id))}
              className={`w-full rounded-md border px-3 py-1.5 text-left disabled:cursor-not-allowed disabled:opacity-50 ${isOpen ? 'border-slate-900 bg-slate-50' : 'border-transparent hover:bg-slate-50'}`}
            >
              <span className="block text-sm font-medium wrap-anywhere text-slate-900">{edition.name}</span>
              <span className="block text-xs text-slate-600">{[editionLook(edition, editions), editionStanding(edition, actions.standings?.get(edition.id))].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Box(props: BoxProps) {
  const { editions, active, current, actions, blocked } = props;
  const archived = editions.filter(({ isArchived }) => isArchived);
  const isAlone = editions.length === 1;
  const [part, setPart] = useState<'list' | 'new' | 'rename'>(isAlone ? 'new' : 'list');
  const { look } = actions;
  useEffect(() => void look(), [look]);
  const isOff = blocked !== null || actions.isBusy;
  return (
    <div className="space-y-3">
      {actions.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {actions.message}
        </p>
      )}
      {blocked === null ? null : <p className="text-sm text-slate-700">{blocked}</p>}
      {part === 'new' ? (
        <NewEditionForm editions={editions} from={current} isBusy={isOff} onCreate={(edition) => void actions.create(edition)} onCancel={isAlone ? undefined : () => setPart('list')} />
      ) : (
        <>
          <EditionList {...props} />
          {part === 'rename' ? (
            <RenameEditionForm current={current} actions={actions} onDone={() => setPart('list')} />
          ) : (
            <div className="flex flex-wrap gap-x-4 border-t border-slate-200 pt-2">
              {editions.length < MAX_EDITIONS ? (
                <button type="button" disabled={isOff} onClick={() => setPart('new')} className={`${TEXT_BUTTON} disabled:opacity-50`}>
                  New variant…
                </button>
              ) : (
                <p className="py-1 text-[13px] text-slate-600">{FULL}</p>
              )}
              <button type="button" onClick={() => setPart('rename')} className={TEXT_BUTTON}>
                Rename
              </button>
              {active.length > 1 && !current.isArchived ? (
                <button type="button" disabled={isOff} onClick={() => void actions.archive(current.id)} className={`${TEXT_BUTTON} disabled:opacity-50`}>
                  Archive
                </button>
              ) : null}
            </div>
          )}
          {archived.length === 0 ? null : <ArchivedEditions editions={editions} archived={archived} actions={actions} />}
        </>
      )}
    </div>
  );
}

/** The variant that is open and the way to the others; for a story with one, only the way to add another. */
export function EditionMenu(props: EditionMenuProps) {
  const { editions, editionId } = props;
  const current = editions.find(({ id }) => id === editionId);
  if (current === undefined) return null;
  const active = activeEditions(editions);
  const label =
    editions.length === 1 ? (
      <span>New variant</span>
    ) : (
      <span className="max-w-48 truncate" title={current.name}>
        <span className="sr-only">Variant: </span>
        {current.name}
        {current.isArchived ? ' · archived' : null}
      </span>
    );
  return (
    <TopBarMenu label={label} side="left" takesFocus={props.takesFocus}>
      {(close) => <Box {...props} current={current} active={active} close={close} />}
    </TopBarMenu>
  );
}
