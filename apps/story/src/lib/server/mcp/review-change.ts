import type { StoryboardView } from '@/components/create/storyboard-view';
import { MAX_APPROVALS, MAX_NOTES, MAX_UPDATE_ITEMS, type StoryboardApproval, type StoryboardDoc, type StoryboardNote } from '@/lib/storyboard-doc';
import { addNote, isApproved, newNoteId, noteAt, noteId, notesOf, withApproval, withNote } from '@/lib/storyboard-notes';
import { ToolError } from './tool';

/**
 * The changes of the *Review* step to the notes and approvals of a version, with the rules of the studio page: a block has
 * one note, and a key frame is approved or has notes of its own, never both. Pure; never changes its input.
 */

type TargetScope = 'scene' | 'frame' | 'block';

export interface WantedNote {
  scope: 'story' | TargetScope;
  target?: string;
  text: string;
}

/** The most ids that an error lists. */
const LISTED_IDS = 20;

const SCOPE_WORDS: Readonly<Record<TargetScope, { one: string; a: string; many: string }>> = {
  scene: { one: 'scene', a: 'a scene', many: 'scenes' },
  frame: { one: 'key frame', a: 'a key frame', many: 'key frames' },
  block: { one: 'building block', a: 'a building block', many: 'building blocks' },
};

const count = (value: number): string => value.toLocaleString('en-US');

function checkVersion(doc: StoryboardDoc, versionId: string): void {
  if (!doc.versions.some(({ id }) => id === versionId)) throw new ToolError('No such version.');
}

const frameIdsOf = (view: StoryboardView): string[] => view.scenes.flatMap(({ frames }) => frames.map(({ snapshotId }) => snapshotId));

function idsOf(view: StoryboardView, scope: TargetScope): string[] {
  if (scope === 'scene') return view.scenes.map(({ sceneId }) => sceneId);
  if (scope === 'frame') return frameIdsOf(view);
  return view.blocks.map(({ block }) => block.id);
}

function checkTarget(view: StoryboardView, versionId: string, scope: TargetScope, target: string): void {
  const ids = idsOf(view, scope);
  if (ids.includes(target)) return;
  const { one, many } = SCOPE_WORDS[scope];
  const listed = ids.length === 0 ? 'none' : `${ids.slice(0, LISTED_IDS).join(', ')}${ids.length > LISTED_IDS ? ', …' : ''}`;
  throw new ToolError(`"${target}" is no ${one} of version ${versionId}. Its ${many}: ${listed}. Take the ids from get_version.`);
}

/** The id of a scene in the version. A note on a scene also takes the id of the script scene, which `get_storyboard` gives. */
function sceneTarget(doc: StoryboardDoc, versionId: string, view: StoryboardView, target: string): string {
  if (idsOf(view, 'scene').includes(target)) return target;
  const made = doc.versions.find(({ id }) => id === versionId)?.scenes?.find(({ sceneId }) => sceneId === target);
  return made?.answerSceneId ?? target;
}

function checkNoteRoom(notes: readonly StoryboardNote[], versionId: string, added: number): void {
  const own = notesOf(notes, versionId).length;
  if (own + added > MAX_UPDATE_ITEMS) {
    throw new ToolError(`Version ${versionId} has ${count(own)} notes and can hold ${count(MAX_UPDATE_ITEMS)}. Delete some first, or update the storyboard.`);
  }
  if (notes.length + added > MAX_NOTES) {
    throw new ToolError(`The storyboard has ${count(notes.length)} notes in all versions and can hold ${count(MAX_NOTES)}. Delete some first.`);
  }
}

/** The notes with the wanted ones at the end; `added` has their ids in the order of `wanted`. */
export function withNewNotes(
  doc: StoryboardDoc,
  versionId: string,
  view: StoryboardView,
  wanted: readonly WantedNote[],
  now: Date,
  newId: () => string = () => newNoteId(),
): { notes: StoryboardNote[]; added: string[] } {
  checkVersion(doc, versionId);
  checkNoteRoom(doc.notes, versionId, wanted.length);
  let notes: StoryboardNote[] = doc.notes;
  const added: string[] = [];
  for (const { scope, target: named, text } of wanted) {
    const target = scope === 'scene' && named !== undefined ? sceneTarget(doc, versionId, view, named) : named;
    if (scope === 'story') {
      if (target !== undefined) throw new ToolError('A note on the story has no target.');
      const id = newId();
      notes = addNote(notes, { id, versionId, reach: { scope }, text }, now);
      added.push(id);
      continue;
    }
    if (target === undefined) throw new ToolError(`A note on ${SCOPE_WORDS[scope].a} needs a target.`);
    checkTarget(view, versionId, scope, target);
    if (scope === 'block') {
      const place = { scope, target };
      const id = noteId(versionId, place);
      if (added.includes(id)) throw new ToolError(`Building block ${target} is named twice. Write one note.`);
      const held = noteAt(notes, versionId, place);
      if (held !== undefined) throw new ToolError(`Building block ${target} has a note already (${held.id}). Delete it first, or write both in one note.`);
      notes = withNote(notes, versionId, place, text, now);
      added.push(id);
      continue;
    }
    if (scope === 'frame' && isApproved(doc.approvals, versionId, target)) {
      throw new ToolError(`Key frame ${target} is approved. Take the approval back first, or put the note on its scene.`);
    }
    const id = newId();
    notes = addNote(notes, { id, versionId, reach: { scope, target }, text }, now);
    added.push(id);
  }
  return { notes, added };
}

/** The notes without these of the version; one id that the version does not have refuses all. */
export function withoutNotes(doc: StoryboardDoc, versionId: string, noteIds: readonly string[]): StoryboardNote[] {
  checkVersion(doc, versionId);
  const own = new Set(notesOf(doc.notes, versionId).map(({ id }) => id));
  const unknown = noteIds.find((id) => !own.has(id));
  if (unknown !== undefined) throw new ToolError(`Version ${versionId} has no note ${unknown}.`);
  const gone = new Set(noteIds);
  return doc.notes.filter((note) => note.versionId !== versionId || !gone.has(note.id));
}

/** The approvals with these key frames approved, or not. A frame that is in the wanted state already is fine. */
export function withFrames(
  doc: StoryboardDoc,
  versionId: string,
  view: StoryboardView,
  frameIds: readonly string[],
  approved: boolean,
  now: Date,
): StoryboardApproval[] {
  checkVersion(doc, versionId);
  frameIds.forEach((frameId) => checkTarget(view, versionId, 'frame', frameId));
  if (approved) {
    const noted = new Set(notesOf(doc.notes, versionId).flatMap(({ scope, target }) => (scope === 'frame' ? [target] : [])));
    const refused = frameIds.find((frameId) => noted.has(frameId) && !isApproved(doc.approvals, versionId, frameId));
    if (refused !== undefined) throw new ToolError(`Key frame ${refused} has a note of its own. Delete the note first.`);
  }
  const approvals = frameIds.reduce((list, frameId) => withApproval(list, versionId, frameId, approved, now), doc.approvals);
  if (approvals.length > MAX_APPROVALS) throw new ToolError(`The storyboard can hold ${count(MAX_APPROVALS)} approvals. Take some back first.`);
  return approvals;
}
