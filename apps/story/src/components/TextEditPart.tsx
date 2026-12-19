'use client';

import { useMemo, useState, type KeyboardEvent } from 'react';
import type { AnswerTextField } from '@visual-flow/story-core';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import { MAX_TEXT } from '@/lib/text-edits/edit-store';
import { answerSnapshotIds, faultsOf, fieldGroups, frameFields, type FieldGroup } from '@/lib/text-edits/frame-fields';
import { EditTimingLine } from './EditTimingLine';
import { StaleEditList } from './StaleEditList';
import { useEditDrafts } from './use-edit-drafts';
import type { LayoutState } from './use-layout-choice';
import type { TextEditsState } from './use-text-edits';

export interface TextEditView {
  edits: TextEditsState;
  /** The faults of the layout made here (ready or failed), shown under the element they name. */
  faults: readonly string[];
  /** The measured layout is drawn: edits are visible. */
  isMeasuredShown: boolean;
  /** The measured layout in use, and whether new letters are loading: the timing of the last edit is read from them. */
  measured: MeasuredLayout;
  isRefreshing: boolean;
}

/** Words longer than this get a taller box. */
const LONG_TEXT = 60;
/** The rows of the taller box. */
const LONG_ROWS = 3;

/** What a viewer gives the *Texts* part: nothing when its story cannot be edited here (no edit key, or no answer laid out here). */
export function textEditView(edits: TextEditsState, layout: LayoutState): TextEditView | undefined {
  if (!edits.isEnabled || !layout.hasSource) return undefined;
  const { measured } = layout;
  const faults = measured.status === 'ready' || measured.status === 'failed' ? measured.faults : [];
  return { edits, faults, isMeasuredShown: layout.shown === 'measured', measured, isRefreshing: layout.isRefreshing };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The texts of the current key frame as inputs; an edit is applied to the layout made here 200 ms after the last keystroke (TM P7). */
export function TextEditPart({ edits, faults, isMeasuredShown, measured, isRefreshing, shownIds, snapshotId }: TextEditView & { shownIds: readonly string[]; snapshotId: string }) {
  const [isEvery, setEvery] = useState(false);
  const { drafts, change, commit } = useEditDrafts(edits.setText);
  const order = useMemo(() => answerSnapshotIds(edits.answer), [edits.answer]);
  const groups = fieldGroups(frameFields(edits.fields, shownIds, snapshotId, isEvery, order));
  return (
    <section data-testid="text-edits" className="text-slate-700">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Texts</span>
        <span data-testid="text-edits-count">{plural(edits.count, 'local edit', 'local edits')}</span>
        {edits.count > 0 ? <DiscardAll count={edits.count} discardAll={edits.discardAll} /> : null}
      </p>
      <p className="text-xs text-slate-500">Edits stay in this browser and are drawn in Measured here; the story&apos;s files do not change.</p>
      {edits.count > 0 && !isMeasuredShown ? <p>The stored layout is shown: your edits are not in it.</p> : null}
      {edits.notice !== null ? (
        <p role="status" className="text-amber-800">
          {edits.notice}
        </p>
      ) : null}
      <label className="flex items-center gap-1 text-xs">
        <input type="checkbox" checked={isEvery} onChange={(event) => setEvery(event.target.checked)} />
        Every text of the story
      </label>
      {groups.length === 0 ? <p>No text of this frame can be edited here.</p> : null}
      {groups.map((group) => (
        <GroupFields key={group.title} group={group} faults={faults} edits={edits} drafts={drafts} change={change} commit={commit} />
      ))}
      <StaleEditList edits={edits} />
      <EditTimingLine revision={edits.revision} appliedAt={edits.appliedAt} measured={measured} isRefreshing={isRefreshing} isMeasuredShown={isMeasuredShown} />
    </section>
  );
}

/** *Discard all edits*, asked once more before it is done. */
function DiscardAll({ count, discardAll }: { count: number; discardAll(): void }) {
  const [isConfirming, setConfirming] = useState(false);
  const style = 'rounded border border-slate-300 px-1.5 text-xs';
  if (!isConfirming) {
    return (
      <button type="button" className={style} onClick={() => setConfirming(true)}>
        Discard all edits
      </button>
    );
  }
  return (
    <span className="flex gap-1">
      <span>{`Discard ${plural(count, 'edit', 'edits')}?`}</span>
      <button
        type="button"
        className={style}
        onClick={() => {
          discardAll();
          setConfirming(false);
        }}
      >
        Yes
      </button>
      <button type="button" className={style} onClick={() => setConfirming(false)}>
        No
      </button>
    </span>
  );
}

interface GroupProps {
  group: FieldGroup;
  faults: readonly string[];
  edits: TextEditsState;
  drafts: Readonly<Record<string, string>>;
  change(key: string, text: string): void;
  commit(): void;
}

function GroupFields({ group, faults, edits, drafts, change, commit }: GroupProps) {
  const groupFaults = group.owner === null ? [] : faultsOf(group.owner, faults);
  return (
    <fieldset data-group={group.title} className="mt-1 rounded border border-slate-200 px-2 py-1">
      <legend className="px-1 text-xs font-semibold text-slate-500">{group.title}</legend>
      {groupFaults.length > 0 ? (
        <ul className="ml-4 list-disc text-red-700">
          {groupFaults.map((fault, index) => (
            <li key={index}>{fault}</li>
          ))}
        </ul>
      ) : null}
      {group.fields.map((field) => (
        <FieldRow key={field.key} field={field} edits={edits} draft={drafts[field.key]} change={change} commit={commit} />
      ))}
    </fieldset>
  );
}

function FieldRow({ field, edits, draft, change, commit }: { field: AnswerTextField; edits: TextEditsState; draft: string | undefined; change(key: string, text: string): void; commit(): void }) {
  const isEdited = field.key in edits.live;
  const value = draft ?? String(edits.live[field.key] ?? field.value);
  // Enter applies at once (Shift+Enter is a new line), but not while an input method is composing a word.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    commit();
  };
  const common = {
    value,
    'data-field': field.key,
    onChange: (event: { target: { value: string } }) => change(field.key, event.target.value),
    onBlur: commit,
    onKeyDown,
    className: 'w-full rounded border border-slate-300 px-1 py-0.5',
  };
  return (
    <div className="mt-1 flex flex-col gap-0.5">
      <label className="flex flex-col gap-0.5">
        <span className="text-xs text-slate-500">{field.label}</span>
        {typeof field.value === 'number' ? <input type="number" step="any" {...common} /> : <textarea rows={field.value.length > LONG_TEXT ? LONG_ROWS : 1} maxLength={MAX_TEXT} {...common} />}
      </label>
      {isEdited ? (
        <span className="flex items-center gap-1">
          <span className="rounded bg-amber-100 px-1 text-xs">edited</span>
          <button type="button" className="rounded border border-slate-300 px-1.5 text-xs" onClick={() => edits.reset(field.key)}>
            Stored words
          </button>
        </span>
      ) : null}
    </div>
  );
}
