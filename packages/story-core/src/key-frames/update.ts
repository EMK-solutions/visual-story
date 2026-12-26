import { z } from 'zod';
import { outputLayers } from '../staging/speaker';
import { frameDifferences, frameLabels, type CompareOptions, type FixedInput, type KeyFramesComparison, type KeyFramesSide } from './compare';
import { frameParts, partInAnswer, partPath, type FramePart, type FramePartRef, type NoteOrigin } from './parts';
import { isMoveWrittenAlike } from './moves';
import { partIsSame } from './part-change';
import { DRAFT_ANSWER_LINES, DRAFT_FIXED_WORDS, DRAFT_HOW_TO } from './draft-words';
import type { KeyFramesSheet } from './sheet';

/**
 * An update of a storyboard from the author's notes (ADR-010 Decision 4, SB P5): what stays fixed,
 * why a request cannot be sent, the request the model gets after its own earlier answer (it
 * answers with its changes only, ADR-013; `merge.ts` puts them into the base), the earlier notes that
 * go along with it (SU P2), the `notApplied` field of its answer, the notes it neither carried out nor listed, and the notes whose part came back the same. A note is on the story, a scene, a key frame, a building block (TT P4) or, as before, a key visual. The model calls
 * stay in `apps/story`. Pure and deterministic.
 */

export const UPDATE_NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual', 'block'] as const;
export type UpdateNoteScope = (typeof UPDATE_NOTE_SCOPES)[number];

export interface UpdateNote {
  /** 'N1', 'N2', … */
  handle: string;
  scope: UpdateNoteScope;
  /** Project scene id, snapshot id, key-visual id, or building-block id (`template:<name>`, `element:<id>`); absent for 'story'. */
  target?: string;
  /** The key frame it was written on, and the part of it (ADR-012): what a frame note is about, an example for a scene or story note. */
  on?: NoteOrigin;
  text: string;
}

/** A note of an earlier update that was carried out. It has no handle, so the model cannot report on it. */
export interface EarlierNote extends Omit<UpdateNote, 'handle'> {
  /** Only a part of it was carried out. */
  partly: boolean;
}

export interface UpdateRequest {
  notes: readonly UpdateNote[];
  /** Approved key frames, by snapshot id. */
  approved: readonly string[];
  /** Notes of earlier updates to keep in mind, oldest first. */
  earlier?: readonly EarlierNote[];
}

export interface NotAppliedNote {
  note: string;
  partly: boolean;
  reason: string;
}

export const notAppliedEntrySchema = z.object({
  note: z.string().regex(/^N[1-9][0-9]{0,2}$/),
  partly: z
    .boolean()
    .nullish()
    .transform((value) => value ?? false),
  reason: z.string().trim().min(1).max(300),
});

type SheetPart = Pick<KeyFramesSheet, 'rows' | 'keyVisuals' | 'blocks'>;
type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

const notesOf = (request: UpdateRequest, scope: UpdateNoteScope): string[] =>
  request.notes.filter((note) => note.scope === scope && note.target !== undefined).map((note) => note.target as string);

/** Decision 3. Frames in sheet order; approved = request.approved that are rows; key visuals in sheet order. */
export function fixedInputOf(sheet: SheetPart, request: UpdateRequest): FixedInput {
  const hasStoryNote = request.notes.some((note) => note.scope === 'story');
  const frameNotes = new Set(notesOf(request, 'frame'));
  const sceneNotes = new Set(notesOf(request, 'scene'));
  const visualNotes = new Set(notesOf(request, 'key-visual'));
  const blockNotes = new Set(notesOf(request, 'block'));
  const notedBlocks = sheet.blocks.filter((block) => blockNotes.has(block.id));
  const noted = new Set(notedBlocks.flatMap((block) => block.reachElementIds));
  const freedByVisuals = new Set([...sheet.keyVisuals.filter((visual) => visualNotes.has(visual.id)).flatMap((visual) => visual.frames), ...notedBlocks.flatMap((block) => block.reaches)]);
  const approved = sheet.rows.map((row) => row.snapshotId).filter((id) => request.approved.includes(id));
  const isFree = (row: SheetPart['rows'][number]): boolean =>
    hasStoryNote || frameNotes.has(row.snapshotId) || sceneNotes.has(row.sceneId) || freedByVisuals.has(row.snapshotId);
  return {
    frames: sheet.rows.filter((row) => approved.includes(row.snapshotId) || !isFree(row)).map((row) => row.snapshotId),
    approved,
    keyVisuals: sheet.keyVisuals.filter((visual) => !visualNotes.has(visual.id) && !noted.has(visual.elementId)).map((visual) => visual.id),
  };
}

const TARGET_WORDS: Readonly<Record<Exclude<UpdateNoteScope, 'story'>, string>> = { scene: 'scene', frame: 'key frame', 'key-visual': 'key visual', block: 'building block' };

/** Whether a note's target is in the sheet. */
function isKnownTarget(sheet: SheetPart, scope: Exclude<UpdateNoteScope, 'story'>, target: string): boolean {
  if (scope === 'scene') return sheet.rows.some((row) => row.sceneId === target);
  if (scope === 'frame') return sheet.rows.some((row) => row.snapshotId === target);
  if (scope === 'block') return sheet.blocks.some((block) => block.id === target);
  return sheet.keyVisuals.some((visual) => visual.id === target);
}

/** Why the request cannot be sent; [] when it can. */
export function updateRequestFaults(sheet: SheetPart, request: UpdateRequest): string[] {
  const faults: string[] = [];
  if (request.notes.length === 0) faults.push('There are no notes to update from.');
  for (const note of request.notes) {
    if (note.scope === 'story') continue;
    const target = note.target ?? '';
    if (!isKnownTarget(sheet, note.scope, target)) faults.push(`A note names ${TARGET_WORDS[note.scope]} "${target}", which is not in this storyboard.`);
  }
  const frameNotes = new Set(notesOf(request, 'frame'));
  for (const id of request.approved) {
    if (!sheet.rows.some((row) => row.snapshotId === id)) faults.push(`Key frame "${id}" is approved but is not in this storyboard.`);
    else if (frameNotes.has(id)) faults.push(`Key frame "${id}" is approved and has a note: remove one of the two.`);
  }
  return faults;
}

/** Why a note's origin does not hold in the storyboard; null when it does. */
function originFault(base: KeyFramesSide, { frameId, part }: NoteOrigin): string | null {
  if (!base.sheet.rows.some((row) => row.snapshotId === frameId)) return `A note was written on key frame "${frameId}", which is not in this storyboard.`;
  if (part === undefined || partPath(frameParts(base, frameId), part).length > 0) return null;
  return `A note was written on ${partInAnswer(base.project, part)} in key frame "${frameId}", which is not seen there. Select the part again or delete the note.`;
}

/** Notes whose `on` names a key frame or a part that the storyboard does not have; [] when none. */
export function noteOriginFaults(base: KeyFramesSide, request: UpdateRequest): string[] {
  return request.notes.flatMap(({ on }) => (on === undefined ? [] : (originFault(base, on) ?? [])));
}

/** A note's text on one line: trimmed, inner line breaks as spaces. */
export const oneLine = (text: string): string => text.trim().replace(/\s*[\r\n]+\s*/g, ' ');

const sceneNumber = (base: KeyFramesSide, sceneId: string): number => base.project.story.sceneIds.indexOf(sceneId) + 1;
const sceneTitle = (base: KeyFramesSide, sceneId: string): string => base.project.story.scenes[sceneId]?.title ?? sceneId;
const labelList = (ids: readonly string[], labels: ReadonlyMap<string, string>): string => ids.map((id) => labels.get(id) ?? id).join(', ');

/** Where a note on a building block is. */
function blockPlace(base: KeyFramesSide, target: string, labels: ReadonlyMap<string, string>): string {
  const block = base.sheet.blocks.find((one) => one.id === target);
  if (block === undefined) return `building block "${target}"`;
  const seen = block.frames.length > 0 ? `in key frames ${labelList(block.frames, labels)}` : 'in no key frame';
  if (block.kind === 'element') return `building block "${target}" (element "${block.elementId}", ${seen})`;
  return `building block "${target}" (template "${block.templateId}", copies ${block.copies.map((copy) => copy.elementId).join(', ')}; ${seen})`;
}

/** A note as its place is written: an earlier one has no handle. */
type PlacedNote = Omit<UpdateNote, 'handle'>;

/** What a note is on, in the words of the request. */
function reachPlace(base: KeyFramesSide, note: PlacedNote, labels: ReadonlyMap<string, string>): string {
  const target = note.target ?? '';
  if (note.scope === 'story') return 'the whole story';
  if (note.scope === 'scene') {
    const frames = base.sheet.rows.filter((row) => row.sceneId === target).map((row) => row.snapshotId);
    return `scene ${sceneNumber(base, target)} "${sceneTitle(base, target)}" (key frames ${labelList(frames, labels)})`;
  }
  if (note.scope === 'frame') {
    const row = base.sheet.rows.find((one) => one.snapshotId === target);
    return row === undefined ? `key frame "${target}"` : `key frame "${target}" (${labels.get(target) ?? '?'} "${row.title}")`;
  }
  if (note.scope === 'block') return blockPlace(base, target, labels);
  const visual = base.sheet.keyVisuals.find((one) => one.id === target);
  if (visual === undefined) return `key visual "${target}"`;
  const seen = visual.frames.length > 0 ? `in key frames ${labelList(visual.frames, labels)}` : 'in no key frame';
  return `key visual "${target}" (${visual.name}, element "${visual.elementId}", ${seen})`;
}

type PartNote = PlacedNote & { on: NoteOrigin & { part: FramePartRef } };
/** A note about one part of its key frame. */
const isPartNote = (note: PlacedNote): note is PartNote => note.scope === 'frame' && note.on?.part !== undefined;
/** A note on a scene or the story that says where the author wrote it. */
const isExampleNote = (note: PlacedNote): note is PlacedNote & { on: NoteOrigin } => (note.scope === 'scene' || note.scope === 'story') && note.on !== undefined;

/** Where a note is: what it is on, then the part it is about, or the example it was written on. */
function notePlace(base: KeyFramesSide, note: PlacedNote, labels: ReadonlyMap<string, string>): string {
  const place = reachPlace(base, note, labels);
  if (isPartNote(note)) return `${place}, on ${partInAnswer(base.project, note.on.part)}`;
  if (!isExampleNote(note)) return place;
  const { frameId, part } = note.on;
  const partWords = part === undefined ? '' : `${partInAnswer(base.project, part)} in `;
  return `${place}, written on ${partWords}key frame "${frameId}" (${labels.get(frameId) ?? '?'}), as an example`;
}

const EARLIER_LINE =
  'Earlier notes of the author, oldest first. They are already carried out in the storyboard you are updating: do nothing new for them, only keep what they asked for in what you change now. A note with a number wins over them, and a later one of them over an earlier one. Never list them in "notApplied".';

/** Whether a key frame shows a part, by what the model calls it: the engine may have numbered a text's words differently since the note was written. */
function showsPart(base: KeyFramesSide, frameId: string, part: FramePartRef): boolean {
  const words = partInAnswer(base.project, part);
  const isShown = (one: FramePart): boolean => (one.kind === part.kind && partInAnswer(base.project, one) === words) || one.children.some(isShown);
  return frameParts(base, frameId).some(isShown);
}

/** An earlier note's place, as a new note's, and what has become of it since. Its key frame may be gone. */
function earlierLine(base: KeyFramesSide, note: EarlierNote, labels: ReadonlyMap<string, string>): string {
  const { on, ...plain } = note;
  const written: PlacedNote = on !== undefined && base.sheet.rows.some((row) => row.snapshotId === on.frameId) ? note : plain;
  const namesPart = isPartNote(written) || isExampleNote(written);
  const part = namesPart ? written.on?.part : undefined;
  const isGone = part !== undefined && !showsPart(base, written.on?.frameId ?? '', part);
  const state = `${isGone ? '; that part is no longer there' : ''}${note.partly ? '; carried out only in part, leave the rest as it is' : ''}`;
  return `- ${notePlace(base, written, labels)}${state}: ${oneLine(note.text)}`;
}

/** The section of the earlier notes with the empty line after it; nothing without them. */
function earlierLines(base: KeyFramesSide, earlier: readonly EarlierNote[], labels: ReadonlyMap<string, string>, head: string): string[] {
  return earlier.length === 0 ? [] : [head, ...earlier.map((note) => earlierLine(base, note, labels)), ''];
}

/** Your own icons and the palette are drawn once for the whole storyboard. */
export const SHARED_LINE = '- Your own icons ("icons") and the palette ("palette") are shared by every key frame, so an icon or a tone seen in a fixed key frame cannot change.';

/** Stat widths and decimals are shared across the story (`areas/stat-widths.ts`, `withStatDecimals`). */
export const NUMBERS_LINE =
  '- Numbers side by side share one width across the story, and a number keeps the decimals it has anywhere: when a number elsewhere changes and a fault names the "width" and "decimals" a number of a fixed key frame had, set those values on it and send that element.';

/** A header, footer, pin or changed text goes on from frame to frame, so a fixed frame can change though it was not sent. */
export const TAKES_OVER_LINE =
  '- A key frame also shows what it takes over from the key frames before it: a header or footer it does not write itself, a pinned element, a changed text. So a change in one key frame can show in a later fixed one. Then send that fixed key frame too, complete, with what keeps it looking the same written in it, such as its own "header" in "contents".';

/** What is said about the hints of fixed key frames. */
export interface FixedHintWords {
  /** After the list of the fixed key frames. */
  frames: string;
  /** After `TAKES_OVER_LINE`. */
  takesOver: string;
}
const UPDATE_HINTS: FixedHintWords = {
  frames: 'Their hints may change when the key frame before them changed.',
  takesOver: 'Send it too when its hint no longer fits the key frame before it.',
};

/** The heading of the fixed input. */
export const FIXED_LINE = 'Fixed: these must look exactly as in the storyboard you are updating. Leave them out of your answer, unless a line below says to send one.';

/** The fixed input in words. `hasSpeaker`: a picture of the story has a layout with a speaker, which stays too. */
export function fixedLines(fixed: FixedInput, labels: ReadonlyMap<string, string>, hints: FixedHintWords = UPDATE_HINTS, hasSpeaker = false, hasKeyVisuals = true): string[] {
  const frames = fixed.frames.map((id) => `${id} (${labels.get(id) ?? '?'}${fixed.approved.includes(id) ? ', approved' : ''})`);
  const frameLine =
    frames.length === 0
      ? '- Key frames: none.'
      : `- Key frames: ${frames.join(', ')}. Same id, the same elements in the same places and sizes, the same contents and looks, the same ${hasSpeaker ? 'layout and camera' : 'camera'}, the same segments. ${hints.frames}`;
  const visualLine =
    fixed.keyVisuals.length === 0
      ? '- Key visuals: none.'
      : `- Key visuals: ${fixed.keyVisuals.join(', ')}. Same id, name, role and element, and the element looks the same.`;
  return [frameLine, ...(frames.length === 0 ? [] : [`${TAKES_OVER_LINE} ${hints.takesOver}`]), ...(hasKeyVisuals ? [visualLine] : []), SHARED_LINE, NUMBERS_LINE];
}

const HOW_TO = [
  'How to carry out the notes:',
  '- A note on a key frame changes that frame; it may add a key frame next to it, or remove it. The segments of a removed key frame go to a key frame next to it that is not fixed. The beats say which key frames are shown and in which order, so send the scene too when you add one. To remove one, put its id in "remove" and send its scene without its beat.',
  '- A note on a scene may change the key frames of that scene that are not fixed. A note on the whole story may change every key frame that is not fixed.',
  '- A note on a key visual changes its element, and so every key frame it is in. An element looks the same in every key frame, so an element seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.',
  '- A note on a building block changes that element ("element:<id>"), or that template in "templates" ("template:<name>") and so every copy made from it, and so every key frame they are in. A building block seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.',
  '- An entry you send takes the place of the one with the same id, so keep the ids; a new key frame, element or key visual gets a new id.',
  '- The words are the author\'s: every segment stays, exactly once, in order, in its scene.',
  '- Never make a different change in place of the one asked. When a note, or a part of it, cannot be carried out, leave that part as it is and list the note in "notApplied" with a short reason the author can act on; "partly": true when the rest of the note was carried out.',
];

const PART_LINE =
  '- "on …" after a key frame names the part the note is about. Change that part, and the rest of the key frame only as far as the change needs, such as room for a larger part. To change the look of an element in this key frame only, let this key frame pick a variant.';
const EXAMPLE_LINE =
  '- "as an example" names where the author wrote the note: it is about everything like it in the key frames the note is on, not about that one alone.';

/** The guide of a draft speaks of a story, never of a storyboard. */
export const inStoryWords = (line: string): string => line.replaceAll('storyboard', 'story');

/** `HOW_TO`, and what a note on a part or with an example needs, only when there is one. */
const howTo = ({ notes }: UpdateRequest, lines: readonly string[]): string[] => [...lines, ...(notes.some(isPartNote) ? [PART_LINE] : []), ...(notes.some(isExampleNote) ? [EXAMPLE_LINE] : [])];

/** How an answer of changes is written. `example`: the JSON object with its fields. */
export const changesAnswerLines = (example: string): string[] => [
  'Answer with your changes only: one JSON object with the fields of a storyboard, holding just the entries that are new or changed. Everything you leave out stays as it is in the storyboard you are updating. A correction is again all your changes to that storyboard, not only what you corrected, and never the whole JSON, whatever is said above.',
  example,
  '- "elements", "snapshots", "keyVisuals" and "scenes" are lists of complete entries: send the whole entry even when one field changes, a panel with all its children, a scene with all its beats.',
  '- "templates", "icons" and "palette" are objects: send only the names that are new or changed, each complete. Send "title" only when it changes.',
  '- "remove" lists the ids to take out, such as elements that no key frame shows any more. Leaving an entry out does not take it out. Leave "remove" out when nothing goes.',
];
const ANSWER_LINES = [
  ...changesAnswerLines('{ "elements": [ … ], "snapshots": [ … ], "remove": { "snapshots": [], "elements": [], "keyVisuals": [] }, "notApplied": [{ "note": "N2", "partly": false, "reason": "…" }] }'),
  '- "notApplied" is [] when every note was carried out.',
];

/** The user turn after the base answer. `isDraft`: the base is an animated draft, whose moves can be changed (ADR-022). */
export function keyFramesUpdateRequest(base: KeyFramesSide, request: UpdateRequest, fixed: FixedInput, { isDraft = false }: { isDraft?: boolean } = {}): string {
  const labels = frameLabels(base.sheet);
  const notes = request.notes.map((note) => `- ${note.handle} · ${notePlace(base, note, labels)}: ${oneLine(note.text)}`);
  return [
    `Update the ${isDraft ? 'story' : 'storyboard'} of your answer above. Carry out each note below and change nothing the notes do not ask for.`,
    '',
    'Notes of the author:',
    ...notes,
    '',
    ...earlierLines(base, request.earlier ?? [], labels, isDraft ? inStoryWords(EARLIER_LINE) : EARLIER_LINE),
    isDraft ? inStoryWords(FIXED_LINE) : FIXED_LINE,
    ...fixedLines(fixed, labels, isDraft ? DRAFT_FIXED_WORDS : UPDATE_HINTS, outputLayers(base.project).includes('speaker'), !isDraft),
    '',
    ...howTo(request, isDraft ? DRAFT_HOW_TO : HOW_TO),
    '',
    ...(isDraft ? DRAFT_ANSWER_LINES : ANSWER_LINES),
  ].join('\n');
}

const NOT_APPLIED_SHAPE = '"notApplied" is a list of { "note": "N1", "partly": false, "reason": "…" }, [] when every note was carried out.';

/** The entries of a `notApplied` list that read, and the faults of the list. */
function readNotApplied(list: readonly unknown[], request: UpdateRequest): { notApplied: NotAppliedNote[]; faults: string[] } {
  const handles = new Set(request.notes.map((note) => note.handle));
  const notApplied: NotAppliedNote[] = [];
  const faults: string[] = [];
  let hasShapeFault = false;
  for (const entry of list) {
    const parsed = notAppliedEntrySchema.safeParse(entry);
    if (!parsed.success) {
      if (!hasShapeFault) faults.push(NOT_APPLIED_SHAPE);
      hasShapeFault = true;
      continue;
    }
    const { note } = parsed.data;
    const twice = `"notApplied" names "${note}" twice.`;
    if (!handles.has(note)) faults.push(`"notApplied" names "${note}", which is no note.`);
    else if (notApplied.some((kept) => kept.note === note)) {
      if (!faults.includes(twice)) faults.push(twice);
    } else notApplied.push(parsed.data);
  }
  return { notApplied, faults };
}

/** The answer without `notApplied`, its entries, and the faults of the field. Never changes the input; a value that is not an object comes back as it is with no entries. */
export function splitUpdateAnswer(answer: unknown, request: UpdateRequest): { answer: unknown; notApplied: NotAppliedNote[]; faults: string[] } {
  if (!isRecord(answer)) return { answer, notApplied: [], faults: [] };
  const { notApplied: field, ...rest } = answer;
  if (field === undefined) return { answer: rest, notApplied: [], faults: [] };
  if (!Array.isArray(field)) return { answer: rest, notApplied: [], faults: [NOT_APPLIED_SHAPE] };
  return { answer: rest, ...readNotApplied(field, request) };
}

const carryOut = (handle: string): string => `Carry it out, or list ${handle} in "notApplied" with the reason.`;

/** Whether a note, not listed in `notApplied`, came back with nothing changed where it points. */
function untouchedNote(base: KeyFramesSide, note: UpdateNote, isSame: (frameId: string) => boolean, visualSame: (id: string) => boolean): string | null {
  const target = note.target ?? '';
  const labels = frameLabels(base.sheet);
  if (note.scope === 'frame') {
    if (!base.sheet.rows.some((row) => row.snapshotId === target) || !isSame(target)) return null;
    return `Note ${note.handle} on key frame "${target}" (${labels.get(target) ?? '?'}) is not carried out: the frame came back the same. ${carryOut(note.handle)}`;
  }
  if (note.scope === 'scene') {
    // A new frame of this scene would need a segment of it, which a frame that came back the same still covers.
    const frames = base.sheet.rows.filter((row) => row.sceneId === target).map((row) => row.snapshotId);
    if (frames.length === 0 || !frames.every(isSame)) return null;
    return `Note ${note.handle} on scene ${sceneNumber(base, target)} is not carried out: its key frames came back the same. ${carryOut(note.handle)}`;
  }
  if (note.scope === 'key-visual') {
    const visual = base.sheet.keyVisuals.find((one) => one.id === target);
    if (visual === undefined || !visualSame(target) || !visual.frames.every(isSame)) return null;
    return `Note ${note.handle} on key visual "${target}" is not carried out: it and its key frames came back the same. ${carryOut(note.handle)}`;
  }
  if (note.scope === 'block') {
    const block = base.sheet.blocks.find((one) => one.id === target);
    if (block === undefined || block.reaches.length === 0 || !block.reaches.every(isSame)) return null;
    return `Note ${note.handle} on building block "${target}" is not carried out: its key frames came back the same. ${carryOut(note.handle)}`;
  }
  return null;
}

/**
 * For the notes of an animated draft: a move the engine timed anew, of which the model wrote nothing, carries
 * out no note. `before`, `after`: the base answer and the merged one.
 */
export function withoutEngineMoves(comparison: KeyFramesComparison, before: unknown, after: unknown): KeyFramesComparison {
  const looksSame = (frameId: string): boolean => comparison.frames.find((frame) => frame.frameId === frameId)?.change === 'same';
  const snapshotsOf = (answer: unknown): unknown[] => (isRecord(answer) && Array.isArray(answer.snapshots) ? answer.snapshots : []);
  const written = (answer: unknown, id: string): string => JSON.stringify(snapshotsOf(answer).find((one) => isRecord(one) && one.id === id) ?? null);
  const frames = comparison.frames.map((frame) => {
    const [only] = frame.differences;
    if (frame.differences.length !== 1 || only?.kind !== 'move' || !isMoveWrittenAlike(before, after, frame.frameId)) return frame;
    // A hidden place written on this frame or the one before shows nowhere but in the move.
    if (written(before, frame.frameId) !== written(after, frame.frameId)) return frame;
    if (only.from.some((source) => looksSame(source) && written(before, source) !== written(after, source))) return frame;
    return { ...frame, change: 'same' as const, differences: [] };
  });
  return { ...comparison, frames };
}

/** Some frame changed, is new or gone, or some key visual is not the same. */
export function keyFramesChanged(comparison: KeyFramesComparison): boolean {
  return comparison.frames.some((frame) => frame.change !== 'same') || comparison.keyVisuals.some((visual) => visual.change !== 'same');
}

const NOTHING_CHANGED = 'Nothing changed. Carry out each note, or list it in "notApplied" with the reason.';

/** Notes neither carried out nor listed: their faults and their handles (in note order); only "nothing changed" when nothing changed and nothing is listed (Decision 6). */
export function ignoredNotes(base: KeyFramesSide, comparison: KeyFramesComparison, request: UpdateRequest, notApplied: readonly NotAppliedNote[]): { faults: string[]; handles: string[] } {
  if (!keyFramesChanged(comparison) && notApplied.length === 0) return { faults: [NOTHING_CHANGED], handles: [] };
  const listed = new Set(notApplied.map((entry) => entry.note));
  const isSame = (frameId: string): boolean => comparison.frames.find((frame) => frame.frameId === frameId)?.change === 'same';
  const visualSame = (id: string): boolean => comparison.keyVisuals.find((visual) => visual.id === id)?.change === 'same';
  const ignored = request.notes
    .filter((note) => !listed.has(note.handle))
    .map((note) => ({ handle: note.handle, fault: untouchedNote(base, note, isSame, visualSame) }))
    .filter((entry): entry is { handle: string; fault: string } => entry.fault !== null);
  return { faults: ignored.map((entry) => entry.fault), handles: ignored.map((entry) => entry.handle) };
}

/** Notes neither carried out nor listed, and "nothing changed" (Decision 6): the faults of `ignoredNotes`. */
export function updateNoteFaults(base: KeyFramesSide, comparison: KeyFramesComparison, request: UpdateRequest, notApplied: readonly NotAppliedNote[]): string[] {
  return ignoredNotes(base, comparison, request, notApplied).faults;
}

/** An update as sent, and the handles of its notes that are listed in `notApplied`, by the model or by code. */
interface SentUpdate {
  request: UpdateRequest;
  fixed: FixedInput;
  notApplied: readonly string[];
}

/** The handles of the notes written on a part that came back the same, though nobody listed them (ADR-012 Decision 5), in note order. A part of a fixed key frame had to stay, so its notes are left out. */
export function notesToCheck(base: KeyFramesSide, after: KeyFramesSide, { request, fixed, notApplied }: SentUpdate, options: CompareOptions = {}): string[] {
  // A draft: when only the move into the frame changed, its note was about motion, which a part does not show.
  const isMotionOnly = (frameId: string): boolean => {
    const differences = options.moves === true ? frameDifferences(base, after, frameId, options) : [];
    return differences.length > 0 && differences.every(({ kind }) => kind === 'move');
  };
  return request.notes
    .filter(({ handle, on }) => {
      if (on?.part === undefined || notApplied.includes(handle) || fixed.frames.includes(on.frameId) || isMotionOnly(on.frameId)) return false;
      return partIsSame(base, after, on.frameId, on.part, options);
    })
    .map(({ handle }) => handle);
}
