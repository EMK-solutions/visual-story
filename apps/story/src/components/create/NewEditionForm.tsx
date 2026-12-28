'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { EDITION_NAME_LIMIT, type EditionSummary, type NewEdition } from '@/lib/story-editions';
import { STORY_SHAPES, type StoryShape } from '@/lib/story-format';
import { adaptProblem, otherShape, suggestedName, type EditionKind } from './edition-words';
import { PAGE_BUTTON } from './page-field';
import { SHAPE_WORDS } from './shape-words';

export interface NewEditionFormProps {
  editions: readonly EditionSummary[];
  /** The variant that is open: the new one starts with its settings. */
  from: EditionSummary;
  isBusy: boolean;
  onCreate: (edition: NewEdition) => void;
  /** Absent: the form is all there is, so there is nothing to go back to. */
  onCancel?: () => void;
}

const LEGEND = 'pb-1 text-[13px] text-slate-600';
const RADIO = 'flex items-start gap-2 py-0.5 text-sm text-slate-900';
const FIELD = 'rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900';
const HINT = 'block text-[13px] text-slate-600';

/** One kind of variant: its name, what its pictures are made from, and why it cannot be chosen. */
function KindOption({ group, isChosen, problem, title, onChoose, children }: { group: string; isChosen: boolean; problem?: string | null; title: string; onChoose: () => void; children: ReactNode }) {
  const isOff = problem !== undefined && problem !== null;
  return (
    <label className={`${RADIO} ${isOff ? 'text-slate-500' : ''}`}>
      <input type="radio" name={group} checked={isChosen} disabled={isOff} onChange={onChoose} className="mt-1" />
      <span>
        {title}
        <span className={HINT}>{isOff ? problem : children}</span>
      </span>
    </label>
  );
}

function ShapeChoice({ shape, onChange }: { shape: StoryShape; onChange: (shape: StoryShape) => void }) {
  const group = useId();
  return (
    <fieldset>
      <legend className={LEGEND}>Shape</legend>
      <div className="flex gap-5">
        {STORY_SHAPES.map((id) => (
          <label key={id} className={RADIO}>
            <input type="radio" name={group} checked={shape === id} onChange={() => onChange(id)} className="mt-1" />
            {SHAPE_WORDS[id].title}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A new variant of one of two kinds (ADR-025): the same content for another screen, whose runs adapt the key frames of
 * the open variant, or new visuals, which are made from the script alone. No model is asked here.
 */
export function NewEditionForm({ editions, from, isBusy, onCreate, onCancel }: NewEditionFormProps) {
  const group = useId();
  /** Null, here and below: the suggested one. */
  const [ownKind, setOwnKind] = useState<EditionKind | null>(null);
  const [ownShape, setOwnShape] = useState<StoryShape | null>(null);
  const [ownName, setOwnName] = useState<string | null>(null);
  const problem = adaptProblem(from);
  const kind: EditionKind = problem !== null ? 'new-visuals' : (ownKind ?? 'same-content');
  const isAdapted = kind === 'same-content';
  const shape = isAdapted ? otherShape(from.keyFramesShape ?? from.shape) : (ownShape ?? from.shape);
  const name = ownName ?? suggestedName(editions, kind, shape);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (name.trim() === '') return;
    // The same content has the look of its source, whichever that is; new visuals get a look to change on its own.
    onCreate({ name: name.trim(), from: from.id, shape, start: isAdapted ? 'adapt' : 'empty', look: isAdapted && !from.hasOwnLook ? 'shared' : 'own' });
  };
  return (
    <form onSubmit={submit} aria-label="New variant" className="flex flex-col gap-3">
      <p className="text-sm text-slate-700">Another visualisation of the same script and voice.</p>
      <fieldset className="flex flex-col gap-1.5">
        <legend className={LEGEND}>What do you want to make?</legend>
        <KindOption group={group} isChosen={isAdapted} problem={problem} title={`The same content in ${SHAPE_WORDS[otherShape(from.keyFramesShape ?? from.shape)].title}`} onChoose={() => setOwnKind('same-content')}>
          {`The key frames of "${from.name}" are laid out again for the other screen, in the same look.`}
        </KindOption>
        <KindOption group={group} isChosen={!isAdapted} title="New visuals" onChoose={() => setOwnKind('new-visuals')}>
          {`Made from the script alone: nothing of the pictures of "${from.name}" is used. Choose their style on the Brief.`}
        </KindOption>
      </fieldset>
      {isAdapted ? null : <ShapeChoice shape={shape} onChange={setOwnShape} />}
      <p className="text-[13px] text-slate-600">The variant starts without key frames. You make them under Create, for the scenes you tick.</p>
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
