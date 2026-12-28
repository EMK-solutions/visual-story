import type { StoryboardNote } from '@/lib/storyboard-doc';
import { isApproved, noteAt, noteLimit, notesOf, type NewNote, type NotePlace } from '@/lib/storyboard-notes';
import type { ReviewActions } from './review-actions';

/** The notes and approvals of one shown version, as the board's controls use them. */
export interface BoardReview {
  versionId: string;
  /** The version's notes, in stored order. */
  notes: readonly StoryboardNote[];
  /** Why no more notes can be added, in words for the author; null when one can. */
  limit: string | null;
  noteText(place: NotePlace): string;
  /** How many notes with text the place has, with or without `on`. */
  noteCount(place: NotePlace): number;
  isApproved(frameId: string): boolean;
  /** Past the limit no note starts. */
  setNote(place: NotePlace, text: string): void;
  /**
   * Nothing while a run is under way, for a new note past the limit, or for one that would start on or move to an approved frame alone.
   * `isKept`: its text was cleared in the field a moment ago, so on an approved frame it does not start there.
   */
  writeNote(note: Omit<NewNote, 'versionId'>, isKept?: boolean): void;
  /** Nothing while a run is under way. */
  removeNote(id: string): void;
  setApproved(frameId: string, approved: boolean): void;
  /** Nothing while a run is under way. Approving leaves out frames with a note of their own. */
  setAllApproved(frameIds: readonly string[], approved: boolean): void;
  /** A run is under way: notes and approvals are read-only. */
  isLocked: boolean;
}

const targetOf = (place: NotePlace): string | undefined => (place.scope === 'story' ? undefined : place.target);

/** Whether a note may be written as it is: its frame alone must not be approved, unless it was there before. */
function mayWrite(review: Pick<BoardReview, 'notes' | 'limit' | 'isApproved'>, { id, reach }: Omit<NewNote, 'versionId'>, isKept: boolean): boolean {
  const before = review.notes.find((note) => note.id === id);
  if (before === undefined && review.limit !== null) return false;
  if (reach.scope !== 'frame' || isKept || (before?.scope === 'frame' && before.target === reach.target)) return true;
  return !review.isApproved(reach.target);
}

/** The frames that *Approve all* or *Take back approvals* changes. */
function changedBy(review: Pick<BoardReview, 'noteCount' | 'isApproved'>, frameIds: readonly string[], approved: boolean): string[] {
  return frameIds.filter((id) => review.isApproved(id) !== approved && (!approved || review.noteCount({ scope: 'frame', target: id }) === 0));
}

/** The review of `versionId`, called `name` on the page: only its own notes and approvals are read or written. */
export function boardReview(actions: ReviewActions, versionId: string, name: string = versionId): BoardReview {
  const kind = actions.run.state.kind;
  const isLocked = kind === 'saving' || kind === 'asking';
  const own = {
    notes: notesOf(actions.notes, versionId),
    limit: noteLimit(actions.notes, versionId, name),
    isApproved: (frameId: string) => isApproved(actions.approvals, versionId, frameId),
  };
  const noteCount = (place: NotePlace) => own.notes.filter((note) => note.scope === place.scope && note.target === targetOf(place) && note.text.trim() !== '').length;
  return {
    versionId,
    ...own,
    noteText: (place) => noteAt(actions.notes, versionId, place)?.text ?? '',
    noteCount,
    setNote: (place, text) => {
      // At the limit a note that is there can still be changed or cleared.
      if (own.limit === null || noteAt(actions.notes, versionId, place) !== undefined) actions.setNote(versionId, place, text);
    },
    writeNote: (note, isKept = false) => {
      if (!isLocked && mayWrite(own, note, isKept)) actions.writeNote({ ...note, versionId });
    },
    removeNote: (id) => {
      if (!isLocked) actions.removeNote(id);
    },
    setApproved: (frameId, approved) => actions.setApproved(versionId, frameId, approved),
    setAllApproved: (frameIds, approved) => {
      if (isLocked) return;
      for (const id of changedBy({ noteCount, isApproved: own.isApproved }, frameIds, approved)) actions.setApproved(versionId, id, approved);
    },
    isLocked,
  };
}
