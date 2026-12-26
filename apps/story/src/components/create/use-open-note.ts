'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { partPath, type FramePart } from '@visual-flow/story-core';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { newNoteId, originFor, type NoteReach } from '@/lib/storyboard-notes';
import type { BoardReview } from './board-review';
import { draftOf, newDraft, notesOn, reachOf, targetOf, type NoteDraft } from './note-draft';
import { selectionKey, type FramePlace, type Selection, type SelectionTarget } from './selection';
import type { StoryboardView } from './storyboard-view';
import type { SelectionState } from './use-selection';

export interface OpenNote {
  draft: NoteDraft;
  /** From the document; '' for a new note. */
  text: string;
  isNew: boolean;
  /** Why the field is off; null when it is on. */
  blocked: 'running' | 'approved' | 'limit' | null;
  /** The field should take the focus; it calls `fieldReady` once it has it. */
  asksField: boolean;
  fieldReady(): void;
  askField(): void;
  write(text: string): void;
  setReach(scope: NoteReach['scope']): void;
  /** A new, empty note on the same selection; asks for the field. */
  addAnother(): void;
  /** Removes it and leaves an empty new note on the same selection; asks for the field. */
  remove(): void;
  /** Selects the note's frame and part, opens it and asks for the field. */
  open(note: StoryboardNote): void;
}

type PartsOf = (frameId: string) => readonly FramePart[];

/** The open note, and the selection it was opened for. */
interface Held {
  key: string;
  draft: NoteDraft;
  /** It was on an approved frame (old data) and its text was cleared in the field, which then stays. */
  isKept?: boolean;
}

/** What the functions read when they are called. */
interface Now {
  selection: SelectionState;
  review: BoardReview | undefined;
  view: StoryboardView;
  partsOf: PartsOf;
  draft: NoteDraft;
  text: string;
  isNew: boolean;
  blocked: OpenNote['blocked'];
  isKept: boolean;
  keep: () => void;
  hold: (selection: Selection, draft: NoteDraft) => void;
  ask: () => void;
}

/** The last note written on the selection, else a new one. */
function heldFor(selection: Selection, notes: readonly StoryboardNote[]): Held {
  const last = notesOn(notes, selection).at(-1);
  return { key: selectionKey(selection), draft: last ? draftOf(last) : newDraft(selection, newNoteId()) };
}

const isOnApproved = (review: BoardReview | undefined, { reach }: NoteDraft): boolean => reach.scope === 'frame' && review?.isApproved(reach.target) === true;

function blockedBy(review: BoardReview | undefined, draft: NoteDraft, isNew: boolean, isKept: boolean): OpenNote['blocked'] {
  if (!review || review.isLocked) return 'running';
  if (!isNew) return null;
  if (isOnApproved(review, draft) && !isKept) return 'approved';
  return review.limit === null ? null : 'limit';
}

function writeText({ review, blocked, draft, isNew, isKept, keep }: Now, text: string): void {
  if (blocked !== null) return;
  if (!isNew && text.trim() === '' && isOnApproved(review, draft)) keep();
  review?.writeNote({ ...draft, text }, isKept);
}

function changeReach({ selection: { selection, select }, review, draft, text, isNew, hold }: Now, scope: NoteReach['scope']): void {
  if (!review || review.isLocked || scope === draft.reach.scope) return;
  // On an approved frame alone a note would do nothing.
  if (scope === 'frame' && review.isApproved(selection.frameId)) return;
  const reach = reachOf(scope, selection);
  const on = originFor(draft.on, reach);
  const next: NoteDraft = { id: draft.id, ...(on !== undefined ? { on } : {}), reach };
  if (!isNew) review.writeNote({ ...next, text });
  if (draft.on !== undefined) return hold(selection, next);
  // Written on no frame, it is selected by its reach.
  const target = targetOf(on, scope);
  select(target);
  hold({ ...selection, target }, next);
}

function startNew({ selection: { selection }, review, hold, ask }: Now): void {
  if (!review || review.isLocked) return;
  hold(selection, newDraft(selection, newNoteId()));
  ask();
}

function removeOpen(now: Now): void {
  now.review?.removeNote(now.draft.id);
  startNew(now);
}

function openNote({ selection, view, partsOf, hold, ask }: Now, note: StoryboardNote): void {
  const { on } = note;
  const draft = draftOf(note);
  const frameId = on?.frameId ?? (draft.reach.scope === 'frame' ? draft.reach.target : selection.selection.frameId);
  const scene = view.scenes.find(({ frames }) => frames.some(({ snapshotId }) => snapshotId === frameId));
  if (!scene) return;
  const place: FramePlace = { frameId, sceneId: scene.sceneId };
  const isLost = on?.part !== undefined && partPath(partsOf(frameId), on.part).length === 0;
  const target: SelectionTarget = isLost ? { kind: 'frame' } : targetOf(on, draft.reach.scope);
  selection.selectIn(place, target);
  hold({ ...place, target, isChosen: true }, draft);
  ask();
}

/**
 * The note in the field. A new selection opens the last note written there, else a new one; the text lives in the document,
 * where a blank note does not exist: its id, origin and reach are kept here. Null without a review. Its functions stay the same.
 */
export function useOpenNote(selection: SelectionState, review: BoardReview | undefined, view: StoryboardView, partsOf: PartsOf): OpenNote | null {
  const selected = selection.selection;
  const notes = review?.notes ?? [];
  const [held, setHeld] = useState<Held>(() => heldFor(selected, notes));
  const [asksField, setAsksField] = useState(false);
  if (held.key !== selectionKey(selected)) setHeld(heldFor(selected, notes));
  else if (held.isKept && !isOnApproved(review, held.draft)) setHeld({ ...held, isKept: false });
  const { draft, isKept = false } = held;
  const stored = notes.find(({ id }) => id === draft.id);
  const text = stored?.text ?? '';
  const isNew = stored === undefined;
  const blocked = blockedBy(review, draft, isNew, isKept);

  const hold = useCallback((on: Selection, next: NoteDraft) => setHeld({ key: selectionKey(on), draft: next }), []);
  const keep = useCallback(() => setHeld((last) => ({ ...last, isKept: true })), []);
  const ask = useCallback(() => setAsksField(true), []);
  const now: Now = { selection, review, view, partsOf, draft, text, isNew, blocked, isKept, keep, hold, ask };
  const nowRef = useRef(now);
  nowRef.current = now;
  const acts = useMemo(
    () => ({
      fieldReady: () => setAsksField(false),
      askField: ask,
      write: (next: string) => writeText(nowRef.current, next),
      setReach: (scope: NoteReach['scope']) => changeReach(nowRef.current, scope),
      addAnother: () => startNew(nowRef.current),
      remove: () => removeOpen(nowRef.current),
      open: (note: StoryboardNote) => openNote(nowRef.current, note),
    }),
    [ask],
  );
  const hasReview = review !== undefined;
  return useMemo(() => (hasReview ? { draft, text, isNew, blocked, asksField, ...acts } : null), [hasReview, draft, text, isNew, blocked, asksField, acts]);
}
