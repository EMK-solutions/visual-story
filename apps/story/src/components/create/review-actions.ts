import type { TextStep } from '@visual-flow/story-core';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import type { NewNote, NotePlace } from '@/lib/storyboard-notes';
import type { CreateRun } from './use-create-run';

/** What step 4 may do besides viewing: notes, approvals, the run and *Restore*. Built by `workspace-actions.ts`. */
export interface ReviewActions {
  /** All notes and approvals of the doc (local edit). */
  notes: readonly StoryboardNote[];
  approvals: readonly StoryboardApproval[];
  /** The one note of a building block or an older key visual. */
  setNote(versionId: string, place: NotePlace, text: string): void;
  /** A note by its id: added, changed, or removed when its text is blank. */
  writeNote(note: NewNote): void;
  removeNote(id: string): void;
  setApproved(versionId: string, frameId: string, approved: boolean): void;
  /** The author's text edits of a version, all of them (TE); absent: texts cannot be changed by hand. */
  setTextSteps?(versionId: string, steps: readonly TextStep[]): void;
  /** The create/update run of the workspace. */
  run: CreateRun;
  /** Makes a version current; throws the route's sentence. */
  restore(versionId: string): Promise<void>;
  /** Deletes every version of the variant, for good; throws the route's sentence. */
  deleteAll(): Promise<void>;
}
