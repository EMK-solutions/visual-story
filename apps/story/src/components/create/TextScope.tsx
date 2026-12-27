'use client';

import { SegmentedSwitch } from '../SegmentedSwitch';
import type { SelectedText } from './use-text-editing';

/** For a text of a template's copy: whether a change is for all copies or for this one. Nothing for any other text. */
export function TextScope({ scope }: Pick<SelectedText, 'scope'>) {
  if (scope === null) return null;
  const { isOwn, copies, differing, setOwn } = scope;
  const options = [
    { id: 'all', label: `All ${copies} copies`, hint: 'Changes the template: every element made from it' },
    { id: 'own', label: 'Only this one', hint: 'It stays a copy of the template, with a difference of its own' },
  ] as const;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <span aria-hidden>Applies to</span>
      <SegmentedSwitch name="Applies to" options={options} value={isOwn ? 'own' : 'all'} onChange={(id) => setOwn(id === 'own')} />
      {!isOwn && differing > 0 && <span>{differing === 1 ? 'One copy keeps what was changed only there.' : `${differing} copies keep what was changed only there.`}</span>}
    </div>
  );
}
