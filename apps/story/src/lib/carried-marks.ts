import { matchedElementId, type KeyFramesSide, type NoteOrigin } from '@visual-flow/story-core';
import { MAX_APPROVALS, MAX_NOTES, type StoryboardApproval, type StoryboardDoc, type StoryboardNote } from '@/lib/storyboard-doc';
import { approvalsOf, carriedApprovals, newNoteId, notesOf } from '@/lib/storyboard-notes';
import type { VersionKept } from '@/lib/version-record';

/**
 * The notes and approvals of a version, copied to one that keeps some of it (a run of scenes) or all of it (a new look)
 * (SS P5, ADR-014). The base keeps its own. Pure and client-safe.
 */

type Marks = Pick<StoryboardDoc, 'notes' | 'approvals'>;

export interface CarryFrom {
  basedOn: string;
  /** Null: everything (a new look). */
  kept: VersionKept | null;
  /** Kept key frames that no longer look as the author saw them: their approvals stay behind. Omitted: none. */
  redrawn?: readonly string[];
  before: KeyFramesSide;
  after: KeyFramesSide;
}

/** The marks of the base that go along, as far as what was kept can tell: a block or key visual may still be gone. */
function marksToCarry({ notes, approvals }: Marks, { basedOn, kept, redrawn = [] }: Pick<CarryFrom, 'basedOn' | 'kept' | 'redrawn'>): Marks {
  const stays = ({ scope, target = '' }: StoryboardNote): boolean =>
    kept === null || (scope === 'scene' ? kept.scenes.includes(target) : scope !== 'frame' || kept.frames.includes(target));
  return {
    notes: notesOf(notes, basedOn).filter(stays),
    approvals: approvalsOf(approvals, basedOn).filter(({ frameId }: StoryboardApproval) => !redrawn.includes(frameId) && (kept === null || kept.frames.includes(frameId))),
  };
}

/** Why the copies do not fit into the document, in words for the author; null when they do. Asked before a run is paid for. */
export function noRoomForMarks(doc: Marks, basedOn: string, kept: VersionKept | null, redrawn: readonly string[] = []): string | null {
  const { notes, approvals } = marksToCarry(doc, { basedOn, kept, redrawn });
  const whose = kept === null ? `version ${basedOn}` : 'the kept scenes';
  if (doc.notes.length + notes.length > MAX_NOTES) return `This storyboard has too many notes to copy those of ${whose}. Delete some first.`;
  if (doc.approvals.length + approvals.length > MAX_APPROVALS) return `This storyboard has too many approvals to copy those of ${whose}. Take some back first.`;
  return null;
}

/** Whether a building block or key visual is in the new storyboard; true for every other place. */
function isThere({ scope, target }: StoryboardNote, { sheet }: KeyFramesSide): boolean {
  if (scope === 'block') return sheet.blocks.some(({ id }) => id === target);
  return scope !== 'key-visual' || sheet.keyVisuals.some(({ id }) => id === target);
}

/** Where a note was written, in the new storyboard: nothing when its key frame was not kept, without a part that is not found. */
function carriedOrigin({ frameId, part }: NoteOrigin, { kept, before, after }: CarryFrom): NoteOrigin | undefined {
  if (kept !== null && !kept.frames.includes(frameId)) return undefined;
  if (part === undefined || part.kind !== 'element') return part === undefined ? { frameId } : { frameId, part };
  const id = matchedElementId(before, after, frameId, part.id);
  return id === null ? { frameId } : { frameId, part: { ...part, id } };
}

/**
 * What to add to the document for the new version: the approvals of kept key frames that look as before; the notes on
 * kept scenes and key frames, on the story, and on blocks and key visuals that are still there. A copied note has a new id; its text, place
 * and time stay.
 */
export function carriedMarks(doc: Marks, from: CarryFrom, versionId: string, now: Date, newId: () => string = newNoteId): Marks {
  const marks = marksToCarry(doc, from);
  const notes = marks.notes
    .filter((note) => isThere(note, from.after))
    .map(({ on: written, ...note }): StoryboardNote => {
      const on = written === undefined ? undefined : carriedOrigin(written, from);
      return { ...note, id: newId(), versionId, ...(on !== undefined ? { on } : {}) };
    });
  return { notes, approvals: carriedApprovals(marks.approvals, from.basedOn, versionId, marks.approvals.map(({ frameId }) => frameId), now) };
}
