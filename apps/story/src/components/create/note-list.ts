import { partPath, type FramePart, type NoteOrigin } from '@visual-flow/story-core';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { notesReaching, type NoteReach } from '@/lib/storyboard-notes';
import { flatParts, partKey } from './selection';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';

/** The notes that reach the frame shown, in groups, and the pins of those written on its parts. Pure. */

/** `number`: 1, 2, … through all groups of the frame shown; the pins use it too. `where`: 'Role brief', 'Frame 1.3 · Offer', 'Scene 1'. */
export interface ListedNote {
  number: number;
  note: StoryboardNote;
  where: string;
  /** The frame it was written on, or the one it is for, is not in this version: it can only be deleted. */
  isLost: boolean;
}

export interface NoteGroup {
  scope: NoteReach['scope'];
  title: string;
  notes: ListedNote[];
}

/** One per noted part of the frame shown. `x`, `y`: its top right corner, kept 2 % inside the picture. `shift`: how many pins already stand there. */
export interface NotePin {
  part: FramePart;
  notes: ListedNote[];
  x: number;
  y: number;
  shift: number;
}

type PartsOf = (frameId: string) => readonly FramePart[];

/** How far a pin stays from the edges, and how near two pins stand at one place (shares of the picture). */
const PIN_ROOM = 0.02;

const labelOf = (view: StoryboardView, frameId: string): string | undefined => view.scenes.flatMap(({ frames }) => frames).find(({ snapshotId }) => snapshotId === frameId)?.label;

/** Where a note with an origin was written, seen from the frame shown. */
function originWords({ frameId, part }: NoteOrigin, shownId: string, view: StoryboardView, partsOf: PartsOf): string {
  const label = labelOf(view, frameId);
  if (label === undefined) return 'frame not found';
  if (part === undefined) return `Frame ${label}`;
  const name = partPath(partsOf(frameId), part).at(-1)?.name ?? 'part not found';
  return frameId === shownId ? name : `Frame ${label} · ${name}`;
}

/** A note for one frame that the version does not have. It reaches no frame, but an update refuses it. */
const isForLostFrame = ({ scope, target = '' }: StoryboardNote, view: StoryboardView): boolean => scope === 'frame' && labelOf(view, target) === undefined;

/** *This frame*, *All of scene 1*, *Whole story*, without empty groups; last, on every frame, the notes for frames that are gone, so that they can be deleted. */
export function noteGroups(
  notes: readonly StoryboardNote[],
  versionId: string,
  scene: SceneView,
  frame: FrameView,
  view: StoryboardView,
  partsOf: PartsOf,
): NoteGroup[] {
  const reaching = notesReaching(notes, versionId, { frameId: frame.snapshotId, sceneId: scene.sceneId });
  const lost = notes.filter((note) => note.versionId === versionId && isForLostFrame(note, view));
  const kinds = [
    { scope: 'frame', title: 'This frame', place: `Frame ${frame.label}`, found: reaching.frame },
    { scope: 'scene', title: `All of scene ${scene.number}`, place: `Scene ${scene.number}`, found: reaching.scene },
    { scope: 'story', title: 'Whole story', place: 'Whole story', found: reaching.story },
    { scope: 'frame', title: 'Frames not in this version', place: 'frame not found', found: lost },
  ] as const;
  return kinds.reduce<NoteGroup[]>((groups, { scope, title, place, found }) => {
    const before = groups.reduce((count, group) => count + group.notes.length, 0);
    const listed = found.map((note, index): ListedNote => ({
      number: before + index + 1,
      note,
      where: note.on === undefined ? place : originWords(note.on, frame.snapshotId, view, partsOf),
      isLost: isForLostFrame(note, view) || (note.on !== undefined && labelOf(view, note.on.frameId) === undefined),
    }));
    return listed.length === 0 ? groups : [...groups, { scope, title, notes: listed }];
  }, []);
}

const inside = (share: number): number => Math.min(1 - PIN_ROOM, Math.max(PIN_ROOM, share));

export function notePins(groups: readonly NoteGroup[], frameId: string, parts: readonly FramePart[]): NotePin[] {
  const here = groups.flatMap(({ notes }) => notes).filter(({ note }) => note.on?.frameId === frameId);
  // Not `Map.groupBy`: Node 20 does not have it.
  const byPart = here.reduce<ReadonlyMap<string, ListedNote[]>>((map, one) => {
    const key = one.note.on?.part === undefined ? '' : partKey(one.note.on.part);
    return new Map([...map, [key, [...(map.get(key) ?? []), one]]]);
  }, new Map());
  const byKey = new Map(flatParts(parts).map((part) => [partKey(part), part]));
  return [...byPart].reduce<NotePin[]>((pins, [key, notes]) => {
    const part = byKey.get(key);
    if (part === undefined) return pins;
    const [x, y] = [inside(part.box.x + part.box.width), inside(part.box.y)];
    const near = pins.filter((pin) => Math.abs(pin.x - x) <= PIN_ROOM && Math.abs(pin.y - y) <= PIN_ROOM);
    return [...pins, { part, notes, x, y, shift: Math.max(-1, ...near.map(({ shift }) => shift)) + 1 }];
  }, []);
}
