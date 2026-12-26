'use client';

import { useState } from 'react';
import type { BuildingBlock } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { NoteBox } from './NoteBox';

export interface BlockNoteProps {
  block: BuildingBlock;
  /** Snapshot id to frame label ('1.2'). */
  labelOf: ReadonlyMap<string, string>;
  review: BoardReview;
  /** The id of the tile's name: it describes the *Note* button. */
  nameId: string;
}

/** The *Note* button of a building block and its box; the box warns when a frame the block reaches is approved. */
export function BlockNote({ block, labelOf, review, nameId }: BlockNoteProps) {
  const [isOpen, setOpen] = useState(false);
  const place = { scope: 'block', target: block.id } as const;
  const note = review.noteText(place);
  const isBoxOpen = isOpen || note !== '';
  // The box stays open once written in: clearing the text removes the note, and the next keystrokes write a new one.
  const writeNote = (text: string) => {
    setOpen(true);
    review.setNote(place, text);
  };
  // At the limit only a note that is there can be written in.
  const isFull = note === '' && review.limit !== null;
  const approved = block.reaches.filter((id) => review.isApproved(id)).map((id) => labelOf.get(id) ?? id);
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
      {isBoxOpen && <NoteBox label={`Note on building block ${block.name}`} value={note} onChange={writeNote} disabled={review.isLocked || isFull} />}
      {isBoxOpen && isFull && <p className="text-xs text-amber-800">{review.limit}</p>}
      {/* Product owner, 2026-12-19: the warning only with a note (or its box open), where it explains why an update will refuse it. */}
      {isBoxOpen && approved.length > 0 && (
        <p className="text-xs text-amber-800">{`It is in the approved frame(s) ${approved.join(', ')}, so an update cannot change its look. Take back approval to let it change.`}</p>
      )}
    </div>
  );
}
