import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { removeNote, withApproval, withApprovalsOf, withNote, withNotesOf, writeNote } from '@/lib/storyboard-notes';
import type { ReviewActions } from './review-actions';
import type { CreateRun } from './use-create-run';
import type { StoryboardState } from './use-storyboard';

/** What the workspace does to the local edit for its steps: step 4's actions, and the marks the server copied to a new version. No React. */

type Change = StoryboardState['change'];

/** Step 4's actions: notes and approvals go into the local edit (saved by the autosave), *Restore* through its route. Nothing that changes nothing is sent. */
export function reviewActions(doc: StoryboardDoc, change: Change, run: CreateRun, restore: ReviewActions['restore']): ReviewActions {
  return {
    notes: doc.notes,
    approvals: doc.approvals,
    setNote: (versionId, place, text) => {
      if (withNote(doc.notes, versionId, place, text, new Date()) === doc.notes) return;
      change((edit) => ({ ...edit, notes: withNote(edit.notes, versionId, place, text, new Date()) }));
    },
    writeNote: (note) => {
      if (writeNote(doc.notes, note, new Date()) === doc.notes) return;
      change((edit) => ({ ...edit, notes: writeNote(edit.notes, note, new Date()) }));
    },
    removeNote: (id) => {
      if (removeNote(doc.notes, id) === doc.notes) return;
      change((edit) => ({ ...edit, notes: removeNote(edit.notes, id) }));
    },
    setApproved: (versionId, frameId, approved) => {
      if (withApproval(doc.approvals, versionId, frameId, approved, new Date()) === doc.approvals) return;
      change((edit) => ({ ...edit, approvals: withApproval(edit.approvals, versionId, frameId, approved, new Date()) }));
    },
    run,
    restore,
  };
}

/**
 * The notes and approvals the server copied to a new version, added to the local edit: a save replaces both lists, so
 * without them the next one would delete the copies. Nothing is sent when none is missing.
 */
export function carryMarks(doc: StoryboardDoc, server: StoryboardDoc, versionId: string, change: Change): void {
  const hasNotes = withNotesOf(doc.notes, server.notes, versionId) === doc.notes;
  const hasApprovals = withApprovalsOf(doc.approvals, server.approvals, versionId) === doc.approvals;
  if (hasNotes && hasApprovals) return;
  change((edit) => ({
    ...edit,
    notes: withNotesOf(edit.notes, server.notes, versionId),
    approvals: withApprovalsOf(edit.approvals, server.approvals, versionId),
  }));
}
