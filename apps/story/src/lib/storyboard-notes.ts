import { fixedInputOf, textVersionBase, type EarlierNote, type FixedInput, type FramePartRef, type KeyFramesSheet, type NoteOrigin, type UpdateNote, type UpdateRequest } from '@visual-flow/story-core';
import { MAX_APPROVALS, MAX_NOTES, MAX_UPDATE_ITEMS, type StoryboardApproval, type StoryboardDoc, type StoryboardNote, type StoryboardVersion, type VersionUpdate } from '@/lib/storyboard-doc';
import type { VersionKept } from '@/lib/version-record';
import { withTextEditsOf } from '@/lib/version-text-edits';

/**
 * Notes and approvals of a storyboard. Each belongs to the version it was written on, and its target is an id of
 * that version: a frame is a snapshot id, a scene the project's scene id, a key visual its `keyVisuals` id, a building block its id (`template:<name>`, `element:<id>`). A place
 * can have several notes (`addNote`); only `withNote` keeps one per place, among the notes without `on`. Pure and client-safe; never changes its input.
 */

/** Where a note is: the whole story, or one scene, key frame, building block or key visual of a version. */
export type NotePlace = { scope: 'story' } | { scope: 'scene' | 'frame' | 'key-visual' | 'block'; target: string };

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const HASH_RADIX = 36;

/** FNV-1a, 32 bits, of the UTF-16 code units of `text`. */
function fnv1a(text: string): number {
  let hash = FNV_OFFSET;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash >>> 0;
}

const targetOf = (place: NotePlace): string | undefined => (place.scope === 'story' ? undefined : place.target);

/** `n-<versionId>-<scope>-<FNV-1a 32 of target, base 36>`; 'story' has no target part. Matches the note id rule. */
export function noteId(versionId: string, place: NotePlace): string {
  const target = targetOf(place);
  const head = `n-${versionId}-${place.scope}`;
  return target === undefined ? head : `${head}-${fnv1a(target).toString(HASH_RADIX)}`;
}

/** Notes that say where they were written (`on`) are never matched by place: they are found by id. */
const isAt = (note: StoryboardNote, versionId: string, place: NotePlace): boolean =>
  note.on === undefined && note.versionId === versionId && note.scope === place.scope && note.target === targetOf(place);

/** The notes of one version, in stored order. */
export function notesOf(notes: readonly StoryboardNote[], versionId: string): StoryboardNote[] {
  return notes.filter((note) => note.versionId === versionId);
}

export function noteAt(notes: readonly StoryboardNote[], versionId: string, place: NotePlace): StoryboardNote | undefined {
  return notes.find((note) => isAt(note, versionId, place));
}

/**
 * Sets one place's note on one version: replaces text and `at` (id kept), adds it at the end, or removes it when the
 * text is blank after trim. Text stored as typed. Never changes the input; the same array when blank text meets no note.
 */
export function withNote(notes: readonly StoryboardNote[], versionId: string, place: NotePlace, text: string, now: Date): StoryboardNote[] {
  const index = notes.findIndex((note) => isAt(note, versionId, place));
  if (text.trim() === '') return index === -1 ? (notes as StoryboardNote[]) : notes.filter((_, at) => at !== index);
  const at = now.toISOString();
  if (index !== -1) return notes.map((note, position) => (position === index ? { ...note, text, at } : note));
  const target = targetOf(place);
  const note: StoryboardNote = { id: noteId(versionId, place), scope: place.scope, ...(target !== undefined ? { target } : {}), versionId, text, at };
  return [...notes, note];
}

/** How far a note can reach: what *Applies to* offers. */
export type NoteReach = { scope: 'story' } | { scope: 'scene' | 'frame'; target: string };

export interface NewNote {
  id: string;
  versionId: string;
  reach: NoteReach;
  on?: NoteOrigin;
  text: string;
}

/** `n-<uuid>`. */
export function newNoteId(random: () => string = () => globalThis.crypto.randomUUID()): string {
  return `n-${random()}`;
}

/** Adds at the end; the same array when the text is blank. */
export function addNote(notes: readonly StoryboardNote[], note: NewNote, now: Date): StoryboardNote[] {
  if (note.text.trim() === '') return notes as StoryboardNote[];
  const { id, versionId, reach, on, text } = note;
  return [...notes, { id, ...reach, ...(on !== undefined ? { on } : {}), versionId, text, at: now.toISOString() }];
}

/** The origin of a note with this reach: on another key frame than the one it was written on, that frame. */
export function originFor(on: NoteOrigin | undefined, reach: NoteReach): NoteOrigin | undefined {
  return reach.scope !== 'frame' || on?.frameId === reach.target ? on : { frameId: reach.target };
}

/** The note with another reach, and the origin that goes with it. */
function withReach(note: StoryboardNote, reach: NoteReach): StoryboardNote {
  const { target: _target, on: _on, ...rest } = note;
  const on = originFor(note.on, reach);
  return { ...rest, ...reach, ...(on !== undefined ? { on } : {}) };
}

/**
 * New text, new reach, or both, with a new `at`; id, place in the list and `on` kept. Blank text removes the note.
 * The same array for an unknown id or when nothing changes.
 */
export function changeNote(notes: readonly StoryboardNote[], id: string, change: { text?: string; reach?: NoteReach }, now: Date): StoryboardNote[] {
  const note = notes.find((one) => one.id === id);
  if (note === undefined) return notes as StoryboardNote[];
  const { text = note.text, reach } = change;
  if (text.trim() === '') return removeNote(notes, id);
  const isMoved = reach !== undefined && (reach.scope !== note.scope || targetOf(reach) !== note.target);
  if (!isMoved && text === note.text) return notes as StoryboardNote[];
  const changed: StoryboardNote = { ...(isMoved ? withReach(note, reach) : note), text, at: now.toISOString() };
  return notes.map((one) => (one === note ? changed : one));
}

/** The same array for an unknown id. */
export function removeNote(notes: readonly StoryboardNote[], id: string): StoryboardNote[] {
  return notes.some((note) => note.id === id) ? notes.filter((note) => note.id !== id) : (notes as StoryboardNote[]);
}

/**
 * The note as the author has it now: added when its id is new, else its text and reach changed; blank text removes it.
 * The same array when nothing changes.
 */
export function writeNote(notes: readonly StoryboardNote[], note: NewNote, now: Date): StoryboardNote[] {
  const { id, text, reach } = note;
  return notes.some((one) => one.id === id) ? changeNote(notes, id, { text, reach }, now) : addNote(notes, note, now);
}

/** The notes of a version that reach a key frame, each list in stored order; block and key-visual notes are not among them. */
export function notesReaching(
  notes: readonly StoryboardNote[],
  versionId: string,
  frame: { frameId: string; sceneId: string },
): { frame: StoryboardNote[]; scene: StoryboardNote[]; story: StoryboardNote[] } {
  const own = notesOf(notes, versionId);
  return {
    frame: own.filter((note) => note.scope === 'frame' && note.target === frame.frameId),
    scene: own.filter((note) => note.scope === 'scene' && note.target === frame.sceneId),
    story: own.filter((note) => note.scope === 'story'),
  };
}

/** Why no more notes can be added on this version, in words for the author; null when one can. */
export function noteLimit(notes: readonly StoryboardNote[], versionId: string, name: string = versionId): string | null {
  if (notesOf(notes, versionId).length >= MAX_UPDATE_ITEMS) {
    return `Version ${name} has ${MAX_UPDATE_ITEMS} notes, the most one update can take. Update the storyboard or delete a note first.`;
  }
  if (notes.length >= MAX_NOTES) return `This storyboard has ${MAX_NOTES} notes in all its versions, the most it can keep. Delete some first.`;
  return null;
}

/** Whether an update would keep every frame as it is, so that no answer to it could be kept. For the page's summary and the server. */
export function leavesNoFrameFree(fixed: FixedInput, sheet: KeyFramesSheet): boolean {
  return fixed.frames.length === sheet.rows.length;
}

/** The approvals of one version, in stored order. */
export function approvalsOf(approvals: readonly StoryboardApproval[], versionId: string): StoryboardApproval[] {
  return approvals.filter((approval) => approval.versionId === versionId);
}

export function isApproved(approvals: readonly StoryboardApproval[], versionId: string, frameId: string): boolean {
  return approvals.some((approval) => approval.versionId === versionId && approval.frameId === frameId);
}

/** Adds (once) or removes one approval; the same array when nothing changes. */
export function withApproval(
  approvals: readonly StoryboardApproval[],
  versionId: string,
  frameId: string,
  approved: boolean,
  now: Date,
): StoryboardApproval[] {
  const has = isApproved(approvals, versionId, frameId);
  if (has === approved) return approvals as StoryboardApproval[];
  if (approved) return [...approvals, { versionId, frameId, at: now.toISOString() }];
  return approvals.filter((approval) => approval.versionId !== versionId || approval.frameId !== frameId);
}

/** The approvals of `basedOn` on `fixedFrames`, copied for `versionId` with `at` = now (for `addVersion`). */
export function carriedApprovals(
  approvals: readonly StoryboardApproval[],
  basedOn: string,
  versionId: string,
  fixedFrames: readonly string[],
  now: Date,
): StoryboardApproval[] {
  const fixed = new Set(fixedFrames);
  const at = now.toISOString();
  return approvalsOf(approvals, basedOn)
    .filter((approval) => fixed.has(approval.frameId))
    .map((approval) => ({ versionId, frameId: approval.frameId, at }));
}

/** The local list plus the server's approvals of `versionId` that it lacks; the same array when none. */
export function withApprovalsOf(local: readonly StoryboardApproval[], server: readonly StoryboardApproval[], versionId: string): StoryboardApproval[] {
  const missing = approvalsOf(server, versionId).filter((approval) => !isApproved(local, versionId, approval.frameId));
  return missing.length === 0 ? (local as StoryboardApproval[]) : [...local, ...missing];
}

/** The local list plus the server's notes of `versionId` that it lacks; the same array when none. */
export function withNotesOf(local: readonly StoryboardNote[], server: readonly StoryboardNote[], versionId: string): StoryboardNote[] {
  const known = new Set(local.map(({ id }) => id));
  const missing = notesOf(server, versionId).filter(({ id }) => !known.has(id));
  return missing.length === 0 ? (local as StoryboardNote[]) : [...local, ...missing];
}

/** `textEdits`: absent when the page has none to say anything about; it stays absent. */
type Marks = Pick<StoryboardDoc, 'notes' | 'approvals' | 'textEdits'>;

/** The newest version of a storyboard; null: it has none. */
export const newestVersionId = (versions: readonly Pick<StoryboardVersion, 'id'>[]): string | null => versions.at(-1)?.id ?? null;

/** The marks of a page without those on versions it had and the server has no more: they were deleted. The same lists when there are none. */
export function withoutGoneMarks({ notes, approvals, textEdits }: Marks, had: StoryboardDoc['versions'], versions: StoryboardDoc['versions']): Marks {
  const gone = new Set(had.map(({ id }) => id).filter((id) => !versions.some((version) => version.id === id)));
  if (gone.size === 0) return { notes, approvals, ...(textEdits ? { textEdits } : {}) };
  return {
    notes: notes.filter(({ versionId }) => versionId === undefined || !gone.has(versionId)),
    approvals: approvals.filter(({ versionId }) => !gone.has(versionId)),
    ...(textEdits ? { textEdits: textEdits.filter(({ versionId }) => !gone.has(versionId)) } : {}),
  };
}

const upTo = <T>(list: T[], limit: number): T[] => (list.length > limit ? list.slice(0, limit) : list);

/**
 * The marks of a page that knew the versions up to `knownVersionId`, with the stored ones of later versions: a run copies
 * marks to its version, and a page that did not see it says nothing about them. Marks of a known version stay as the
 * page has them. As many as fit; the same lists when nothing is added.
 */
export function withLaterMarks({ notes, approvals, textEdits }: Marks, stored: Marks & Pick<StoryboardDoc, 'versions'>, knownVersionId: string | null): Marks {
  const known = knownVersionId === null ? 0 : Number(knownVersionId.slice(1));
  const later = stored.versions.filter(({ id }) => Number(id.slice(1)) > known);
  return {
    notes: upTo(later.reduce((list, { id }) => withNotesOf(list, stored.notes, id), notes), MAX_NOTES),
    approvals: upTo(later.reduce((list, { id }) => withApprovalsOf(list, stored.approvals, id), approvals), MAX_APPROVALS),
    ...(textEdits ? { textEdits: later.reduce((list, { id }) => withTextEditsOf(list, stored.textEdits, id), textEdits) } : {}),
  };
}

/** Where each id of a scope stands in the sheet; an id not in it stands after all that are. */
function sheetOrder(sheet: KeyFramesSheet): Record<StoryboardNote['scope'], (target: string | undefined) => number> {
  const sceneIds = [...new Set(sheet.rows.map((row) => row.sceneId))];
  const frameIds = sheet.rows.map((row) => row.snapshotId);
  const visualIds = sheet.keyVisuals.map((visual) => visual.id);
  const blockIds = sheet.blocks.map((block) => block.id);
  const rank = (ids: readonly string[]) => (target: string | undefined) => {
    const index = target === undefined ? -1 : ids.indexOf(target);
    return index === -1 ? ids.length : index;
  };
  return { story: () => 0, scene: rank(sceneIds), frame: rank(frameIds), 'key-visual': rank(visualIds), block: rank(blockIds) };
}

const SCOPE_ORDER: readonly StoryboardNote['scope'][] = ['story', 'scene', 'frame', 'block', 'key-visual'];

/**
 * The base version's notes with non-blank text as the engine's request: handles N1… in the order story, scenes (sheet
 * order), frames (sheet order), building blocks (sheet order), key visuals (sheet order); a target not in the sheet last in its scope. `noteIds[i]` is
 * the doc note id of handle N(i+1). Approved: the version's approvals, in sheet order (one not in the sheet last).
 */
export function updateRequestOf(
  notes: readonly StoryboardNote[],
  approvals: readonly StoryboardApproval[],
  versionId: string,
  sheet: KeyFramesSheet,
): { request: UpdateRequest; noteIds: string[] } {
  const order = sheetOrder(sheet);
  const kept = notesOf(notes, versionId).filter((note) => note.text.trim() !== '');
  // Array.prototype.sort is stable, so notes of the same place rank keep their stored order.
  const sorted = SCOPE_ORDER.flatMap((scope) => kept.filter((note) => note.scope === scope).sort((a, b) => order[scope](a.target) - order[scope](b.target)));
  const requestNotes: UpdateNote[] = sorted.map((note, index) => ({
    handle: `N${index + 1}`,
    scope: note.scope,
    ...(note.scope !== 'story' && note.target !== undefined ? { target: note.target } : {}),
    ...(note.on !== undefined ? { on: note.on } : {}),
    text: note.text,
  }));
  const approved = approvalsOf(approvals, versionId)
    .map((approval) => approval.frameId)
    .sort((a, b) => order.frame(a) - order.frame(b));
  return { request: { notes: requestNotes, approved }, noteIds: sorted.map((note) => note.id) };
}

/** What became of a note of an update. */
export type NoteOutcome = 'not-applied' | 'partly' | 'check' | 'applied';

/** A note both not applied and to check is not applied. */
export function noteOutcome({ notApplied, toCheck = [] }: VersionUpdate, noteId: string): NoteOutcome {
  const entry = notApplied.find((one) => one.noteId === noteId);
  if (entry) return entry.partly ? 'partly' : 'not-applied';
  return toCheck.includes(noteId) ? 'check' : 'applied';
}

export const MAX_EARLIER_NOTES = 20;

interface EarlierUpdate {
  update: VersionUpdate;
  /** What each later run of scenes on the way kept. */
  kept: readonly VersionKept[];
}

/**
 * The update records from `versionId` back along `basedOn`, oldest first, through runs of scenes and new looks. A
 * `basedOn` is looked for only before its version, so the walk ends.
 */
function updateChain(versions: readonly StoryboardVersion[], versionId: string): EarlierUpdate[] {
  const chain: EarlierUpdate[] = [];
  const passed: VersionKept[] = [];
  let index = versions.findIndex((version) => version.id === versionId);
  while (index !== -1) {
    const { update, basedOn, kept } = versions[index] as StoryboardVersion;
    if (update) chain.unshift({ update, kept: [...passed] });
    if (kept) passed.push(kept);
    index = versions.slice(0, index).findIndex((version) => version.id === basedOn);
  }
  return chain;
}

/** The notes of one update that were carried out, in the order written. */
function carriedOut(update: VersionUpdate): EarlierNote[] {
  // Stored in handle order; the sort is stable, so notes of the same time keep it.
  return [...update.notes]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .flatMap((note) => {
      const outcome = noteOutcome(update, note.id);
      if (outcome !== 'applied' && outcome !== 'partly') return [];
      const { scope, target, on, text } = note;
      return [{ scope, ...(target !== undefined ? { target } : {}), ...(on !== undefined ? { on } : {}), text, partly: outcome === 'partly' }];
    });
}

/** A note after a run of scenes: gone with its scene or key frame (a new one may have its id), without `on` when that key frame went. */
function afterRun(note: EarlierNote, { scenes, frames }: VersionKept): EarlierNote[] {
  const { scope, target = '', on } = note;
  if ((scope === 'scene' && !scenes.includes(target)) || (scope === 'frame' && !frames.includes(target))) return [];
  if (on === undefined || frames.includes(on.frameId)) return [note];
  const { on: _on, ...rest } = note;
  return [rest];
}

/** The notes carried out on the way to `versionId` that are still about something of it, oldest first. */
const carriedOutBefore = (versions: readonly StoryboardVersion[], versionId: string): EarlierNote[] =>
  updateChain(versions, versionId).flatMap(({ update, kept }) => kept.reduce((notes, one) => notes.flatMap((note) => afterRun(note, one)), carriedOut(update)));

/** The carried-out notes on the whole story, oldest first, each text once; for new scenes (SS P5). */
export function storyNotesOf(versions: readonly StoryboardVersion[], versionId: string): string[] {
  const texts = carriedOutBefore(versions, versionId).flatMap(({ scope, text }) => (scope === 'story' ? [text.trim()] : []));
  return texts.filter((text, index) => !texts.includes(text, index + 1)).slice(-MAX_EARLIER_NOTES);
}

/** Whether a key frame that the note reaches may change. A place that is gone reaches none. */
function reachesFreeFrame(sheet: KeyFramesSheet, note: EarlierNote, fixed: FixedInput): boolean {
  const unreached = new Set(fixedInputOf(sheet, { notes: [{ ...note, handle: 'N1' }], approved: [] }).frames);
  return sheet.rows.some(({ snapshotId }) => !unreached.has(snapshotId) && !fixed.frames.includes(snapshotId));
}

/** The id of a note's part; a text without the number of its wording, which can differ from version to version. */
const repeatPartId = ({ kind, id }: FramePartRef): string => (kind === 'element' ? (textVersionBase(id) ?? id) : id);

/** The same for two notes that ask the same of the same place. */
const repeatKey = ({ scope, target, on, text }: Omit<UpdateNote, 'handle'>): string =>
  JSON.stringify([scope, target ?? null, on?.part?.kind ?? null, on?.part ? repeatPartId(on.part) : null, text.trim()]);

/** The notes carried out on the way to `versionId` that a new update should keep in mind, oldest first. */
export function earlierNotes(
  versions: readonly StoryboardVersion[],
  versionId: string,
  sheet: KeyFramesSheet,
  sent: { request: UpdateRequest; fixed: FixedInput },
): EarlierNote[] {
  const reaching = carriedOutBefore(versions, versionId).filter((note) => reachesFreeFrame(sheet, note, sent.fixed));
  const asked = new Set(sent.request.notes.map(repeatKey));
  const kept = reaching.filter((note, index) => {
    const key = repeatKey(note);
    return !asked.has(key) && !reaching.slice(index + 1).some((later) => repeatKey(later) === key);
  });
  return kept.slice(-MAX_EARLIER_NOTES);
}
