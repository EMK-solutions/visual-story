'use client';

import { useId, useState, type FormEvent } from 'react';
import { EDITION_NAME_LIMIT, type EditionSummary, type NewEdition } from '@/lib/story-editions';
import { STORY_SHAPES, type StoryShape } from '@/lib/story-format';
import { copyProblem, suggestedName } from './edition-words';
import { PAGE_BUTTON } from './page-field';

export interface NewEditionFormProps {
  editions: readonly EditionSummary[];
  /** The variant that is open: the new one starts with its settings. */
  from: EditionSummary;
  isBusy: boolean;
  onCreate: (edition: NewEdition) => void;
  /** Absent: the form is all there is, so there is nothing to go back to. */
  onCancel?: () => void;
}

const SHAPE_WORDS: Readonly<Record<StoryShape, string>> = { '16:9': 'Wide 16:9', '9:16': 'Tall 9:16' };
const LEGEND = 'pb-1 text-[13px] text-slate-600';
const RADIO = 'flex items-start gap-2 py-0.5 text-sm text-slate-900';
const FIELD = 'rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900';

function ShapeChoice({ shape, onChange }: { shape: StoryShape; onChange: (shape: StoryShape) => void }) {
  const group = useId();
  return (
    <fieldset>
      <legend className={LEGEND}>Shape</legend>
      <div className="flex gap-5">
        {STORY_SHAPES.map((id) => (
          <label key={id} className={RADIO}>
            <input type="radio" name={group} checked={shape === id} onChange={() => onChange(id)} className="mt-1" />
            {SHAPE_WORDS[id]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** `problem`: why the key frames cannot come along; null: they can. */
function StartChoice({ isCopy, problem, onChange }: { isCopy: boolean; problem: string | null; onChange: (isCopy: boolean) => void }) {
  const group = useId();
  return (
    <fieldset>
      <legend className={LEGEND}>Start with</legend>
      <label className={`${RADIO} ${problem === null ? '' : 'text-slate-500'}`}>
        <input type="radio" name={group} checked={isCopy} disabled={problem !== null} onChange={() => onChange(true)} className="mt-1" />
        <span>
          The key frames of today, with their notes
          {problem === null ? null : <span className="block text-[13px]">{problem}</span>}
        </span>
      </label>
      <label className={RADIO}>
        <input type="radio" name={group} checked={!isCopy} onChange={() => onChange(false)} className="mt-1" />
        No key frames: make them under Create
      </label>
    </fieldset>
  );
}

/** A new variant: its name, its shape, and whether the key frames of the open one come along. No model is asked. */
export function NewEditionForm({ editions, from, isBusy, onCreate, onCancel }: NewEditionFormProps) {
  /** Null, here and below: the suggested one. */
  const [ownName, setOwnName] = useState<string | null>(null);
  const [ownShape, setOwnShape] = useState<StoryShape | null>(null);
  const [isWanted, setWanted] = useState(true);
  const shape = ownShape ?? from.shape;
  const problem = copyProblem(from, shape);
  const isCopy = isWanted && problem === null;
  const name = ownName ?? suggestedName(editions, from, shape);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (name.trim() !== '') onCreate({ name: name.trim(), from: from.id, shape, start: isCopy ? 'copy' : 'empty' });
  };
  return (
    <form onSubmit={submit} aria-label="New variant" className="flex flex-col gap-3">
      <p className="text-sm text-slate-700">{`Another visualisation of the same script. It starts with the settings of "${from.name}".`}</p>
      <ShapeChoice shape={shape} onChange={setOwnShape} />
      <StartChoice isCopy={isCopy} problem={problem} onChange={setWanted} />
      <label className="flex flex-col gap-1 text-[13px] text-slate-600">
        Name
        <input value={name} maxLength={EDITION_NAME_LIMIT} onChange={(event) => setOwnName(event.target.value)} className={FIELD} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={isBusy || name.trim() === ''} className="min-h-[34px] rounded-md bg-slate-900 px-3 text-sm text-white disabled:opacity-50">
          Make the variant
        </button>
        {onCancel === undefined ? null : (
          <button type="button" onClick={onCancel} className={PAGE_BUTTON}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
