import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { removeNote, withApproval, withNote, writeNote } from '@/lib/storyboard-notes';
import { withTextStepsOf } from '@/lib/version-text-edits';
import type { ReviewActions } from './review-actions';
import type { CreateRun } from './use-create-run';
import type { StoryboardState } from './use-storyboard';

/** What the workspace does to the local edit for step 4. No React. */

type Change = StoryboardState['change'];

/** Step 4's actions: notes and approvals go into the local edit (saved by the autosave), *Restore* and *Delete all versions* through their routes. Nothing that changes nothing is sent. */
export function reviewActions(doc: StoryboardDoc, change: Change, run: CreateRun, { restore, deleteAll }: Pick<ReviewActions, 'restore' | 'deleteAll'>): ReviewActions {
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
    setTextSteps: (versionId, steps) => change((edit) => ({ ...edit, textEdits: withTextStepsOf(edit.textEdits, versionId, steps) })),
    run,
    restore,
    deleteAll,
  };
}
