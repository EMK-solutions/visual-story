'use client';

import type { NotePlace } from '@/lib/storyboard-notes';
import type { BoardReview } from './board-review';
import { sceneNoteLabel } from './create-outcome';
import { NoteBox } from './NoteBox';
import type { FrameView, SceneView } from './storyboard-view';

export interface NotesTabProps {
  scene: SceneView;
  frame: FrameView;
  /** Absent: view only. */
  review?: BoardReview;
  /** The player rests on a frame. */
  isStill: boolean;
}

const STORY_PLACE = { scope: 'story' } as const;

/** The note of one place, written as it is typed. */
function PlaceNote({ label, place, review }: { label: string; place: NotePlace; review: BoardReview }) {
  return <NoteBox label={label} value={review.noteText(place)} onChange={(text) => review.setNote(place, text)} disabled={review.isLocked} />;
}

/** The note on the frame and *Approve frame*: a key frame is approved or has notes, never both. */
function FramePart({ frame, review }: { frame: FrameView; review: BoardReview }) {
  const id = frame.snapshotId;
  const place = { scope: 'frame', target: id } as const;
  const isApproved = review.isApproved(id);
  // An approval can always be taken back, whatever notes the frame has.
  const isBlocked = !isApproved && review.noteCount(place) > 0;
  return (
    <div className="space-y-2">
      {isApproved ? (
        <p className="text-sm font-medium text-emerald-700">✓ Approved. An update cannot change this frame.</p>
      ) : (
        <PlaceNote key={`frame:${id}`} label={`Note on frame ${frame.label}`} place={place} review={review} />
      )}
      <button
        type="button"
        aria-pressed={isApproved}
        disabled={review.isLocked || isBlocked}
        onClick={() => review.setApproved(id, !isApproved)}
        className={`rounded-md border border-slate-300 px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${isApproved ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
      >
        Approve frame
      </button>
      {isBlocked && <p className="text-xs text-slate-500">Remove the note to approve this frame.</p>}
    </div>
  );
}

/** The *Notes* tab: the notes on the frame shown, on its scene and on the story. */
export function NotesTab({ scene, frame, review, isStill }: NotesTabProps) {
  if (!review) return <p className="text-sm text-slate-600">Notes are off in this view.</p>;
  if (!isStill) return <p className="text-sm text-slate-600">Pause to read and write notes.</p>;
  return (
    <div className="space-y-3">
      <FramePart frame={frame} review={review} />
      <hr className="border-slate-200" />
      <PlaceNote key={`scene:${scene.sceneId}`} label={sceneNoteLabel(scene.number, scene.title)} place={{ scope: 'scene', target: scene.sceneId }} review={review} />
      <PlaceNote key="story" label="Note on the story" place={STORY_PLACE} review={review} />
    </div>
  );
}
