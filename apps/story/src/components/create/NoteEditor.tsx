'use client';

import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from 'react';
import { NOTE_TEXT_LIMIT } from '@/lib/storyboard-doc';
import { AppliesTo } from './AppliesTo';
import type { BoardReview } from './board-review';
import { LimitedField } from './LimitedField';
import { NotePath } from './NotePath';
import { noteLabel } from './reach-words';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';
import type { OpenNote } from './use-open-note';
import type { SelectionState } from './use-selection';

export interface NoteEditorProps {
  view: StoryboardView;
  scene: SceneView;
  frame: FrameView;
  selection: SelectionState;
  note: OpenNote;
  review: BoardReview;
  /** *Esc* in the field. */
  onLeave: () => void;
}

const FIELD = 'w-full rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500';
const BUTTON = 'rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

/** Puts the cursor at the end of the field when the note asks for it. A field that is off gives the focus to *Take approval back*, if there. */
function useAskedField(root: RefObject<HTMLDivElement | null>, { asksField, fieldReady }: OpenNote) {
  useEffect(() => {
    if (!asksField) return;
    const field = root.current?.querySelector('textarea');
    if (field && !field.disabled) {
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    } else root.current?.querySelector<HTMLElement>('[data-take-back]')?.focus();
    fieldReady();
  }, [root, asksField, fieldReady]);
}

/** Why the field is off, and the way out of an approval. */
function BlockedReason({ note, frame, review }: Pick<NoteEditorProps, 'note' | 'frame' | 'review'>) {
  const id = useId();
  if (note.blocked === null) return null;
  if (note.blocked === 'running') return <p className="text-xs text-slate-600">Notes cannot be changed while the update runs.</p>;
  if (note.blocked === 'limit') return <p className="text-xs text-amber-800">{review.limit}</p>;
  const takeBack = () => {
    review.setApproved(frame.snapshotId, false);
    note.askField();
  };
  return (
    <div className="space-y-1">
      <p id={id} className="text-xs text-slate-600">
        Frame {frame.label} is approved: an update cannot change it. Take the approval back to write a note on it, or apply the note to the scene or the story: it is then an example for the other frames.
      </p>
      <button type="button" data-take-back="" aria-describedby={id} onClick={takeBack} className={BUTTON}>
        Take approval back
      </button>
    </div>
  );
}

/** The open note: where it is, its text, which is saved as typed, and how far it reaches. */
export function NoteEditor({ view, scene, frame, selection, note, review, onLeave }: NoteEditorProps) {
  const root = useRef<HTMLDivElement>(null);
  useAskedField(root, note);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    // It ends the composition of the input method, and nothing else on the page.
    if (event.nativeEvent.isComposing) return event.stopPropagation();
    event.preventDefault();
    onLeave();
  };
  return (
    <div ref={root} className="space-y-2">
      <NotePath scene={scene} frame={frame} selection={selection} />
      <div onKeyDown={onKeyDown} className="flex flex-col gap-1 text-xs">
        <LimitedField
          key={note.draft.id}
          kind="textarea"
          label={noteLabel(selection.selection, selection.path, scene, frame)}
          className={FIELD}
          rows={4}
          limit={NOTE_TEXT_LIMIT}
          placeholder="What should change?"
          value={note.text}
          onChange={note.write}
          disabled={note.blocked !== null}
        />
      </div>
      <BlockedReason note={note} frame={frame} review={review} />
      <AppliesTo view={view} frame={frame} note={note} review={review} />
      {!note.isNew && (
        <div className="flex gap-2">
          <button type="button" disabled={review.isLocked} onClick={note.addAnother} className={BUTTON}>
            Add another note
          </button>
          <button type="button" disabled={review.isLocked} onClick={note.remove} className={BUTTON}>
            Delete note
          </button>
        </div>
      )}
    </div>
  );
}
