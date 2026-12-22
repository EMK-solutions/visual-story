import type { StoryboardApproval, StoryboardNote, StoryboardScene } from '@/lib/storyboard-doc';
import type { NewNote, NotePlace } from '@/lib/storyboard-notes';
import type { CreateRun } from './use-create-run';

/** What step 4 may do besides viewing: notes, approvals, the run and *Restore*. Built by `StudioWorkspace`. */
export interface ReviewActions {
  /** All notes and approvals of the doc (local edit). */
  notes: readonly StoryboardNote[];
  approvals: readonly StoryboardApproval[];
  /** The doc's scenes: an update needs the words of its base version. */
  scenes: readonly StoryboardScene[];
  /** The one note of a building block or an older key visual. */
  setNote(versionId: string, place: NotePlace, text: string): void;
  /** A note by its id: added, changed, or removed when its text is blank. */
  writeNote(note: NewNote): void;
  removeNote(id: string): void;
  setApproved(versionId: string, frameId: string, approved: boolean): void;
  /** The create/update run of the workspace. */
  run: CreateRun;
  /** Makes a version current; throws the route's sentence. */
  restore(versionId: string): Promise<void>;
}
