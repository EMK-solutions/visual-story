'use client';

import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { NOTE_TEXT_LIMIT } from '@/lib/storyboard-doc';
import { AppliesTo } from './AppliesTo';
import { ApproveFrame } from './ApproveFrame';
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
  /** *Esc* in the field, or on what stands in its place. */
  onLeave: () => void;
}

const FIELD = 'w-full rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500';
const BUTTON = 'rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

/** Puts the cursor at the end of the field when the note asks for it. On an approved frame *Take back approval* stands in its place and takes the focus. */
function useAskedField(root: RefObject<HTMLDivElement | null>, { asksField, fieldReady }: OpenNote) {
  useEffect(() => {
    if (!asksField) return;
    const field = root.current?.querySelector('textarea');
    if (field && !field.disabled) {
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    } else root.current?.querySelector<HTMLElement>('[data-approval]')?.focus();
    fieldReady();
  }, [root, asksField, fieldReady]);
}

/** Why the field is off, or at the limit only *Add another note*. */
function BlockedReason({ note, review }: Pick<NoteEditorProps, 'note' | 'review'>) {
  if (note.blocked === 'running') return <p className="text-xs text-slate-600">Notes cannot be changed while the update runs.</p>;
  return note.blocked !== 'approved' && review.limit !== null ? <p className="text-xs text-amber-800">{review.limit}</p> : null;
}

/** The open note: where it is, its text, which is saved as typed, and how far it reaches. A note for an approved frame alone has the approval in place of the text. */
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
    <div ref={root} data-note-editor className="space-y-2">
      <NotePath scene={scene} frame={frame} selection={selection} />
      <div onKeyDown={onKeyDown} className="flex flex-col gap-1 text-xs">
        {note.blocked === 'approved' ? (
          <ApproveFrame frame={frame} review={review} onChange={note.askField} />
        ) : (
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
        )}
      </div>
      <BlockedReason note={note} review={review} />
      <AppliesTo view={view} frame={frame} note={note} review={review} />
      {/* Always there: with the first letter the pop-up would grow, and the field move under the cursor. */}
      <div className="flex gap-2">
        <button type="button" disabled={note.isNew || review.isLocked || review.limit !== null} onClick={note.addAnother} className={BUTTON}>
          Add another note
        </button>
        <button type="button" disabled={note.isNew || review.isLocked} onClick={note.remove} className={BUTTON}>
          Delete note
        </button>
      </div>
    </div>
  );
}
