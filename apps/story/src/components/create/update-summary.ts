import {
  fixedInputOf,
  noteOriginFaults,
  partPath,
  updateRequestFaults,
  type FixedInput,
  type FramePart,
  type UpdateNote,
  type UpdateRequest,
} from '@visual-flow/story-core';
import { MAX_UPDATE_ITEMS, type StoryboardNote, type StoryboardVersion } from '@/lib/storyboard-doc';
import { earlierNotes, leavesNoFrameFree, updateRequestOf, wordsChanged } from '@/lib/storyboard-notes';
import type { LoadedBoard } from './loaded-board';
import { lostPlace } from './note-list';
import { notePlaceWords } from './note-places';
import { frameRanges } from './reach-words';
import type { ReviewActions } from './review-actions';

/** What *Update storyboard* would send and what it may change, read before the paid run. From the functions the server uses. Pure. */

export interface SummaryNote {
  id: string;
  where: string;
  text: string;
  /** Why it cannot do what it asks; null when it can. */
  warning: string | null;
}

export interface UpdateSummary {
  notes: SummaryNote[];
  /** How many notes of earlier updates go along with the new ones; null for none. */
  earlier: string | null;
  /** The three lines; null when there is no such frame. */
  mayChange: string | null;
  approved: string | null;
  stays: string | null;
  /** Why the update cannot start; null when it can. */
  reason: string | null;
}

type PartsOf = (frameId: string) => readonly FramePart[];

const NO_NOTES = 'Write a note on a frame, a scene, a building block or the story first.';
const WORDS_CHANGED = 'The words changed since this version, and an update keeps them. Make a new storyboard in step 3.';
const LOST_NOTE = 'A note is for something that is not in this version. Delete it in the Notes tab.';
const NOTHING_FREE = 'No frame may change: every frame the notes reach is approved. Take back an approval first.';

/** The request, the notes it sends as stored, and what stays fixed. */
interface Sent {
  board: LoadedBoard;
  request: UpdateRequest;
  notes: StoryboardNote[];
  fixed: FixedInput;
  partsOf: PartsOf;
}

const framesWord = (ids: readonly string[]): string => (ids.length === 1 ? 'frame' : 'frames');
const named = ({ view }: LoadedBoard, ids: readonly string[]): string => `${framesWord(ids)} ${frameRanges(view, ids)}`;

/** The approved frames a building block or key visual is seen in. */
function approvedSeen({ board, fixed }: Sent, { scope, target = '' }: UpdateNote): string[] {
  const { view } = board;
  let seen: readonly string[] = [];
  if (scope === 'block') seen = view.blocks.find(({ block }) => block.id === target)?.block.reaches ?? [];
  if (scope === 'key-visual') seen = view.keyVisuals.find(({ id }) => id === target)?.frames ?? [];
  return fixed.approved.filter((id) => seen.includes(id));
}

/** Whether the note alone would free some frame, but frees none because of the approvals. */
function isStopped({ board: { sheet }, request }: Sent, note: UpdateNote): boolean {
  const freesNone = (approved: readonly string[]) => leavesNoFrameFree(fixedInputOf(sheet, { notes: [note], approved }), sheet);
  return freesNone(request.approved) && !freesNone([]);
}

function warningOf(sent: Sent, note: UpdateNote): string | null {
  const approved = approvedSeen(sent, note);
  if (approved.length > 0) return `It is in approved ${named(sent.board, approved)}, so its look cannot change.`;
  return isStopped(sent, note) ? 'Every frame it reaches is approved.' : null;
}

/** The author's words for a fault of the request, else the engine's. */
function faultWords({ board, request, notes, partsOf }: Sent, fault: string): string {
  const { view } = board;
  const frames = view.scenes.flatMap((scene) => scene.frames);
  const isSeen = (frameId: string) => frames.some(({ snapshotId }) => snapshotId === frameId);
  if (notes.some((note) => lostPlace(note, view) !== null || (note.on !== undefined && !isSeen(note.on.frameId)))) return LOST_NOTE;
  const noted = request.approved.filter((id) => request.notes.some((note) => note.scope === 'frame' && note.target === id));
  if (noted.length === 1) return `Frame ${frameRanges(view, noted)} is approved and has a note of its own. Take back the approval or delete the note.`;
  if (noted.length > 1) return `Frames ${frameRanges(view, noted)} are approved and have notes of their own. Take back the approvals or delete the notes.`;
  const lostPart = notes.find(({ on }) => on?.part !== undefined && partPath(partsOf(on.frameId), on.part).length === 0);
  if (lostPart?.on) return `A note was written on a part that is not in frame ${frameRanges(view, [lostPart.on.frameId])}. Open it in the Notes tab and delete it.`;
  return fault;
}

/** The first reason that holds, in the server's order. */
function reasonOf(sent: Sent, actions: Pick<ReviewActions, 'scenes'>): string | null {
  const { board, request, fixed } = sent;
  const { version, sheet, project } = board;
  if (wordsChanged(actions.scenes, version)) return WORDS_CHANGED;
  if (request.notes.length === 0) return NO_NOTES;
  if (request.notes.length > MAX_UPDATE_ITEMS) {
    return `Version ${version.id} has ${request.notes.length} notes; one update takes at most ${MAX_UPDATE_ITEMS}. Delete some first.`;
  }
  const fault = updateRequestFaults(sheet, request)[0] ?? noteOriginFaults({ project, sheet }, request)[0];
  if (fault !== undefined) return faultWords(sent, fault);
  return leavesNoFrameFree(fixed, sheet) ? NOTHING_FREE : null;
}

/** The sentence about the earlier notes; it counts what the server sends. */
function earlierLine({ board, request, fixed }: Sent, versions: readonly StoryboardVersion[]): string | null {
  const count = earlierNotes(versions, board.version.id, board.sheet, { request, fixed }).length;
  if (count === 0) return null;
  return `${count} earlier ${count === 1 ? 'note goes' : 'notes go'} along, so that what you asked for before is kept.`;
}

/** The three lines about the frames; all null without notes. */
function lines({ board, request, fixed }: Sent): Pick<UpdateSummary, 'mayChange' | 'approved' | 'stays'> {
  if (request.notes.length === 0) return { mayChange: null, approved: null, stays: null };
  const all = board.view.scenes.flatMap((scene) => scene.frames.map(({ snapshotId }) => snapshotId));
  const free = all.filter((id) => !fixed.frames.includes(id));
  const kept = fixed.frames.filter((id) => !fixed.approved.includes(id));
  const stay = (ids: readonly string[]) => (ids.length === 1 ? 'stays as it is' : 'stay as they are');
  return {
    mayChange: free.length === 0 ? null : `May change: ${named(board, free)}.`,
    approved: fixed.approved.length === 0 ? null : `Approved, ${stay(fixed.approved)}: ${named(board, fixed.approved)}.`,
    stays: kept.length === 0 ? null : `${kept.length === 1 ? 'Stays as it is' : 'Stay as they are'}: ${named(board, kept)}.`,
  };
}

export function updateSummary(
  board: LoadedBoard,
  versions: readonly StoryboardVersion[],
  actions: Pick<ReviewActions, 'notes' | 'approvals' | 'scenes'>,
  partsOf: PartsOf,
): UpdateSummary {
  const { request, noteIds } = updateRequestOf(actions.notes, actions.approvals, board.version.id, board.sheet);
  const notes = noteIds.flatMap((id) => actions.notes.find((note) => note.id === id) ?? []);
  const sent: Sent = { board, request, notes, fixed: fixedInputOf(board.sheet, request), partsOf };
  return {
    notes: notes.map((note, index) => {
      const asked = request.notes[index];
      return { id: note.id, where: notePlaceWords(note, board.view, partsOf).where, text: note.text, warning: asked ? warningOf(sent, asked) : null };
    }),
    earlier: earlierLine(sent, versions),
    ...lines(sent),
    reason: reasonOf(sent, actions),
  };
}
