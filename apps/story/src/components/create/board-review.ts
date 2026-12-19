import { isApproved, noteAt, type NotePlace } from '@/lib/storyboard-notes';
import type { ReviewActions } from './review-actions';

/** The notes and approvals of one shown version, as the board's controls use them. */
export interface BoardReview {
  noteText(place: NotePlace): string;
  isApproved(frameId: string): boolean;
  setNote(place: NotePlace, text: string): void;
  setApproved(frameId: string, approved: boolean): void;
  /** A run is under way: notes and approvals are read-only. */
  isLocked: boolean;
}

/** The review of `versionId`: only its own notes and approvals are read or written. */
export function boardReview(actions: ReviewActions, versionId: string): BoardReview {
  const kind = actions.run.state.kind;
  return {
    noteText: (place) => noteAt(actions.notes, versionId, place)?.text ?? '',
    isApproved: (frameId) => isApproved(actions.approvals, versionId, frameId),
    setNote: (place, text) => actions.setNote(versionId, place, text),
    setApproved: (frameId, approved) => actions.setApproved(versionId, frameId, approved),
    isLocked: kind === 'saving' || kind === 'asking',
  };
}
