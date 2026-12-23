import type { FrameDifference, FramePart } from '@visual-flow/story-core';
import type { StoryboardVersion, VersionUpdate } from '@/lib/storyboard-doc';
import { noteOutcome, type NoteOutcome } from '@/lib/storyboard-notes';
import { notePlaceWords, type NotePlaceWords } from './note-places';
import { frameRanges, listed } from './reach-words';
import type { VersionComparison } from './storyboard-compare';
import type { StoryboardView } from './storyboard-view';
import type { BaseVersion } from './use-base-version';

/** What became of each note of an update, in words for the *Update* tab. Pure. */

export interface ReportNote extends NotePlaceWords {
  id: string;
  text: string;
  outcome: NoteOutcome;
  /** 'Applied', 'Not applied: …', 'Check: this part looks the same'. */
  words: string;
}

export interface UpdateReport {
  /** What needs attention first; within one outcome in the order sent. */
  notes: ReportNote[];
  /** '4 notes sent: 2 applied, 1 not applied, 1 to check'. */
  counts: string;
  /** 'Stayed as they were: frames 1.1 and 1.2.' */
  stayed: string | null;
}

/** What the panel's *Update* tab shows and does. */
export interface UpdateTabInfo {
  basedOn: string;
  report: UpdateReport | null;
  /** The version it was made from, for the line of changes. */
  base: BaseVersion | null;
  onClose: () => void;
}

/** The order of the list. */
const LISTED: readonly NoteOutcome[] = ['not-applied', 'partly', 'check', 'applied'];
const COUNTED: readonly [NoteOutcome, string][] = [
  ['applied', 'applied'],
  ['partly', 'partly applied'],
  ['not-applied', 'not applied'],
  ['check', 'to check'],
];

const OUTCOME_WORDS: Readonly<Record<NoteOutcome, (reason: string) => string>> = {
  'not-applied': (reason) => `Not applied: ${reason}`,
  partly: (reason) => `Partly applied: ${reason}`,
  check: () => 'Check: this part looks the same',
  applied: () => 'Applied',
};

function outcomeOf(update: VersionUpdate, noteId: string): { outcome: NoteOutcome; words: string } {
  const outcome = noteOutcome(update, noteId);
  const reason = update.notApplied.find((one) => one.noteId === noteId)?.reason ?? '';
  return { outcome, words: OUTCOME_WORDS[outcome](reason) };
}

export function countWords(update: VersionUpdate): string {
  const outcomes = update.notes.map(({ id }) => noteOutcome(update, id));
  const parts = COUNTED.flatMap(([outcome, word]) => {
    const count = outcomes.filter((one) => one === outcome).length;
    return count === 0 ? [] : [`${count} ${word}`];
  });
  const sent = `${outcomes.length} ${outcomes.length === 1 ? 'note' : 'notes'} sent`;
  return parts.length === 0 ? sent : `${sent}: ${parts.join(', ')}`;
}

function stayedWords(frameIds: readonly string[], view: StoryboardView): string | null {
  if (frameIds.length === 0) return null;
  const [stayed, noun] = frameIds.length === 1 ? ['Stayed as it was', 'frame'] : ['Stayed as they were', 'frames'];
  return `${stayed}: ${noun} ${frameRanges(view, frameIds)}.`;
}

function framesLine(name: string, view: StoryboardView, ids: readonly string[]): string[] {
  return ids.length === 0 ? [] : [`${name}: ${ids.length === 1 ? 'frame' : 'frames'} ${frameRanges(view, ids)}.`];
}

/** 'Changed: frames 1.3 to 1.5.', 'New: frame 1.2.', 'Gone: 1.4 The offer (in v1).', of the rows `sinceUpdate` gives. */
export function changeLines({ rows }: VersionComparison, view: StoryboardView, basedOn: string): string[] {
  const idsOf = (kind: 'changed' | 'new') => rows.filter((row) => row.change === kind).map((row) => row.frameId);
  const gone = rows.filter((row) => row.change === 'gone').map((row) => `${row.label} ${row.title}`);
  const lines = [...framesLine('Changed', view, idsOf('changed')), ...framesLine('New', view, idsOf('new')), ...(gone.length === 0 ? [] : [`Gone: ${listed(gone)} (in ${basedOn}).`])];
  return lines.length === 0 ? ['No frame changed.'] : lines;
}

/** What the check of an update lets a fixed frame change (title, hint), its words, and its layout, which is written, not laid out. */
const CHECKED_KINDS: ReadonlySet<FrameDifference['kind']> = new Set(['title', 'hint', 'segments', 'staging']);

/**
 * *Compare* as the *Update* tab and the marks read it. The server checked that a fixed frame came back as it was, but a
 * version laid out by an earlier engine differs in boxes and looks: such a frame counts only its title, hint, words and layout.
 */
export function sinceUpdate(comparison: VersionComparison, fixedFrames: readonly string[]): VersionComparison {
  const fixed = new Set(fixedFrames);
  const rows = comparison.rows.map((row) =>
    row.change === 'changed' && fixed.has(row.frameId) && !row.kinds.some((kind) => CHECKED_KINDS.has(kind)) ? { ...row, change: 'same' as const } : row,
  );
  return { ...comparison, rows };
}

/** The fixed frames without those that changed all the same, in title, hint, words or layout. */
function stayedFrames(frameIds: readonly string[], compared: VersionComparison | undefined): string[] {
  const changed = new Set(compared?.rows.filter((row) => row.change === 'changed').map((row) => row.frameId));
  return frameIds.filter((id) => !changed.has(id));
}

/** Null: the version has no record of its notes. `compared`: `sinceUpdate` of the two versions, once the one before is read. */
export function updateReport(
  version: StoryboardVersion,
  view: StoryboardView,
  partsOf: (frameId: string) => readonly FramePart[],
  compared?: VersionComparison,
): UpdateReport | null {
  const { update } = version;
  if (!update) return null;
  const notes = update.notes.map((note): ReportNote => ({ id: note.id, text: note.text, ...notePlaceWords(note, view, partsOf), ...outcomeOf(update, note.id) }));
  return {
    notes: [...notes].sort((one, other) => LISTED.indexOf(one.outcome) - LISTED.indexOf(other.outcome)),
    counts: countWords(update),
    stayed: stayedWords(stayedFrames(update.fixed.frames, compared), view),
  };
}
