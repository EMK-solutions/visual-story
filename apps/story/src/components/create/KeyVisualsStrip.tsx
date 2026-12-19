'use client';

import { useId, useMemo, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { FrameStill } from './FrameStill';
import { keyVisualProject } from './key-visual-still';
import { NoteBox } from './NoteBox';
import type { KeyVisualView, StoryboardView } from './storyboard-view';

interface KeyVisualCardProps {
  project: Project;
  view: StoryboardView;
  visual: KeyVisualView;
  review?: BoardReview;
}

interface KeyVisualNoteProps {
  view: StoryboardView;
  visual: KeyVisualView;
  review: BoardReview;
  /** The id of the card's name: it describes the *Note* button. */
  nameId: string;
}

function KeyVisualNote({ view, visual, review, nameId }: KeyVisualNoteProps) {
  const [isOpen, setOpen] = useState(false);
  const place = { scope: 'key-visual', target: visual.id } as const;
  const note = review.noteText(place);
  const isBoxOpen = isOpen || note !== '';
  // The box stays open once written in: clearing the text removes the note, and the next keystrokes write a new one.
  const writeNote = (text: string) => {
    setOpen(true);
    review.setNote(place, text);
  };
  const frames = view.scenes.flatMap((scene) => scene.frames);
  const approved = visual.frames.filter((id) => review.isApproved(id)).flatMap((id) => frames.find((frame) => frame.snapshotId === id)?.label ?? []);
  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-expanded={isBoxOpen}
        aria-describedby={nameId}
        disabled={review.isLocked}
        onClick={() => setOpen(!isBoxOpen)}
        className="rounded-md border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Note
      </button>
      {isBoxOpen && <NoteBox label={`Note on key visual ${visual.name}`} value={note} onChange={writeNote} disabled={review.isLocked} />}
      {/* Product owner, 2026-12-19: the warning only with a note (or its box open), where it explains why an update will refuse it. */}
      {isBoxOpen && approved.length > 0 && (
        <p className="text-xs text-amber-800">{`It is in the approved frame(s) ${approved.join(', ')}, so an update cannot change its look. Unapprove them to let it change.`}</p>
      )}
    </div>
  );
}

function KeyVisualCard({ project, view, visual, review }: KeyVisualCardProps) {
  const firstId = visual.frames[0];
  const frame = view.scenes.flatMap((scene) => scene.frames).find((one) => one.snapshotId === firstId);
  const nameId = useId();
  const closeUp = useMemo(() => (firstId === undefined ? null : keyVisualProject(project, firstId, visual.elementId)), [project, firstId, visual.elementId]);
  return (
    <li className="w-48 shrink-0 space-y-1">
      {closeUp !== null && frame !== undefined && <FrameStill project={closeUp} seconds={frame.seconds} label={`Close-up of ${visual.name}`} />}
      <p id={nameId} className="text-sm font-semibold text-slate-900">
        {visual.name}
      </p>
      <p className="text-xs text-slate-600">{visual.role}</p>
      <p className="text-xs text-slate-500">{visual.frameLabels.length === 0 ? 'not seen in a frame' : `in frames ${visual.frameLabels.join(', ')}`}</p>
      {review && <KeyVisualNote view={view} visual={visual} review={review} nameId={nameId} />}
    </li>
  );
}

/** The key visuals of a storyboard, each with a close-up and the frames it is seen in; with a review, a note per key visual. */
export function KeyVisualsStrip({ project, view, review }: { project: Project; view: StoryboardView; review?: BoardReview }) {
  return (
    <section aria-label="Key visuals" className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">Key visuals</h3>
      {view.keyVisuals.length === 0 ? (
        <p className="text-sm text-slate-600">No key visuals in this storyboard.</p>
      ) : (
        <ul className="flex gap-3 overflow-x-auto pb-1">
          {view.keyVisuals.map((visual) => (
            <KeyVisualCard key={visual.id} project={project} view={view} visual={visual} review={review} />
          ))}
        </ul>
      )}
    </section>
  );
}
