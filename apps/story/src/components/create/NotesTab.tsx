'use client';

import { ApproveFrame } from './ApproveFrame';
import type { BoardReview } from './board-review';
import type { NoteGroup } from './note-list';
import { NoteEditor } from './NoteEditor';
import { NoteList } from './NoteList';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';
import type { OpenNote } from './use-open-note';
import type { SelectionState } from './use-selection';

export interface NotesTabProps {
  view: StoryboardView;
  scene: SceneView;
  frame: FrameView;
  /** Absent: view only. */
  review?: BoardReview;
  selection: SelectionState;
  /** The note in the field; null without a review. */
  note: OpenNote | null;
  /** The notes that reach the frame shown. */
  groups: readonly NoteGroup[];
  /** *Esc* in the field. */
  onLeave: () => void;
  /** False while the note is in the pop-up of the enlarged frame. */
  hasEditor: boolean;
  /** The player rests on a frame. */
  isStill: boolean;
}

/** The *Notes* tab: the note on what is selected, the notes that reach the frame shown, and its approval. */
export function NotesTab({ view, scene, frame, review, selection, note, groups, onLeave, hasEditor, isStill }: NotesTabProps) {
  if (!review || !note) return <p className="text-sm text-slate-600">Notes are off in this view.</p>;
  if (!isStill) return <p className="text-sm text-slate-600">Pause to read and write notes.</p>;
  // Approving can turn the editor into the approval; the focus then goes on to its button.
  const onApproval = () => {
    if (note.draft.reach.scope === 'frame') note.askField();
  };
  return (
    <div className="space-y-3">
      {hasEditor && (
        <>
          <NoteEditor view={view} scene={scene} frame={frame} selection={selection} note={note} review={review} onLeave={onLeave} />
          <hr className="border-slate-200" />
        </>
      )}
      <NoteList groups={groups} note={note} review={review} />
      {/* Else the editor shows the approval. */}
      {!(hasEditor && note.blocked === 'approved') && (
        <>
          <hr className="border-slate-200" />
          <ApproveFrame frame={frame} review={review} onChange={onApproval} />
        </>
      )}
    </div>
  );
}
