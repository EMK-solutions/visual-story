import { isApproved, noteAt, notesOf, type NotePlace } from '@/lib/storyboard-notes';
import type { ReviewActions } from './review-actions';

/** The notes and approvals of one shown version, as the board's controls use them. */
export interface BoardReview {
  noteText(place: NotePlace): string;
  /** How many notes with text the place has, with or without `on`. */
  noteCount(place: NotePlace): number;
  isApproved(frameId: string): boolean;
  setNote(place: NotePlace, text: string): void;
  setApproved(frameId: string, approved: boolean): void;
  /** A run is under way: notes and approvals are read-only. */
  isLocked: boolean;
}

const targetOf = (place: NotePlace): string | undefined => (place.scope === 'story' ? undefined : place.target);

/** The review of `versionId`: only its own notes and approvals are read or written. */
export function boardReview(actions: ReviewActions, versionId: string): BoardReview {
  const kind = actions.run.state.kind;
  return {
    noteText: (place) => noteAt(actions.notes, versionId, place)?.text ?? '',
    noteCount: (place) =>
      notesOf(actions.notes, versionId).filter((note) => note.scope === place.scope && note.target === targetOf(place) && note.text.trim() !== '').length,
    isApproved: (frameId) => isApproved(actions.approvals, versionId, frameId),
    setNote: (place, text) => actions.setNote(versionId, place, text),
    setApproved: (frameId, approved) => actions.setApproved(versionId, frameId, approved),
    isLocked: kind === 'saving' || kind === 'asking',
  };
}
