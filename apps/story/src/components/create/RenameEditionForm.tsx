'use client';

import { useState, type FormEvent } from 'react';
import { EDITION_NAME_LIMIT, type EditionSummary } from '@/lib/story-editions';
import { PAGE_BUTTON } from './page-field';
import type { EditionActions } from './use-editions';

export interface RenameEditionFormProps {
  current: EditionSummary;
  actions: EditionActions;
  onDone: () => void;
}

/** Another name for the open variant. */
export function RenameEditionForm({ current, actions, onDone }: RenameEditionFormProps) {
  const [name, setName] = useState(current.name);
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (name.trim() === '') return;
    if (await actions.rename(current.id, name.trim())) onDone();
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="flex gap-2">
      <input autoFocus aria-label="Name of the variant" value={name} maxLength={EDITION_NAME_LIMIT} onChange={(event) => setName(event.target.value)} className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900" />
      <button type="submit" disabled={actions.isBusy || name.trim() === ''} className={PAGE_BUTTON}>
        Save
      </button>
      <button type="button" onClick={onDone} className={PAGE_BUTTON}>
        Cancel
      </button>
    </form>
  );
}
