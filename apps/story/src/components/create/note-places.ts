import { partPath, type FramePart, type NoteOrigin } from '@visual-flow/story-core';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { sceneLabel } from './create-outcome';
import type { SceneView, StoryboardView } from './storyboard-view';

/** Where a note of a version is, in words for a list of notes of all its frames. Pure. */

export interface NotePlaceWords {
  where: string;
  /** The frame a click opens; null when there is none in this version. */
  frameId: string | null;
}

type PartsOf = (frameId: string) => readonly FramePart[];

const gone = (kind: string, name: string): string => `${kind} ${name} (not in this version)`;
const labelOf = (view: StoryboardView, frameId: string): string | undefined => view.scenes.flatMap(({ frames }) => frames).find(({ snapshotId }) => snapshotId === frameId)?.label;
const sceneOf = (view: StoryboardView, sceneId: string): SceneView | undefined => view.scenes.find((scene) => scene.sceneId === sceneId);

function blockPlace(target: string, view: StoryboardView): NotePlaceWords {
  const found = view.blocks.find(({ block }) => block.id === target);
  if (found) return { where: `Building block ${found.block.name}`, frameId: found.block.frames[0] ?? null };
  return { where: gone('Building block', target.replace(/^(template|element):/, '')), frameId: null };
}

function visualPlace(target: string, view: StoryboardView): NotePlaceWords {
  const visual = view.keyVisuals.find(({ id }) => id === target);
  if (visual) return { where: `Key visual ${visual.name}`, frameId: visual.frames[0] ?? null };
  return { where: gone('Key visual', `"${target}"`), frameId: null };
}

/** The frame a note is for: a frame note's own, else the first of a scene note's scene. */
function targetFrame({ scope, target = '' }: StoryboardNote, view: StoryboardView): string | null {
  if (scope === 'frame') return labelOf(view, target) === undefined ? null : target;
  return scope === 'scene' ? (sceneOf(view, target)?.frames[0]?.snapshotId ?? null) : null;
}

/** 'Frame 1.2 · The brief step', 'Frame 1.2', or what is not found of it. */
function originWords({ frameId, part }: NoteOrigin, view: StoryboardView, partsOf: PartsOf): string {
  const label = labelOf(view, frameId);
  if (label === undefined) return gone('Frame', `"${frameId}"`);
  if (part === undefined) return `Frame ${label}`;
  return `Frame ${label} · ${partPath(partsOf(frameId), part).at(-1)?.name ?? 'part not in this version'}`;
}

/** How far a note written on a frame reaches beyond it. */
function reachWords({ scope, target = '' }: StoryboardNote, view: StoryboardView): string {
  if (scope === 'story') return ', for the whole story';
  if (scope !== 'scene') return '';
  const scene = sceneOf(view, target);
  return scene ? `, for all of scene ${scene.number}` : ', for a scene that is not in this version';
}

/** A note without `on`: its target says where it is. */
function targetPlace(note: StoryboardNote, view: StoryboardView): NotePlaceWords {
  const { scope, target = '' } = note;
  const frameId = targetFrame(note, view);
  if (scope === 'story') return { where: 'Whole story', frameId };
  if (scope === 'frame') {
    const label = labelOf(view, target);
    return { where: label === undefined ? gone('Frame', `"${target}"`) : `Frame ${label}`, frameId };
  }
  const scene = sceneOf(view, target);
  return { where: scene ? sceneLabel(scene.number, scene.title) : gone('Scene', `"${target}"`), frameId };
}

export function notePlaceWords(note: StoryboardNote, view: StoryboardView, partsOf: PartsOf): NotePlaceWords {
  const { scope, target = '', on } = note;
  if (scope === 'block') return blockPlace(target, view);
  if (scope === 'key-visual') return visualPlace(target, view);
  if (on === undefined) return targetPlace(note, view);
  return {
    where: `${originWords(on, view, partsOf)}${reachWords(note, view)}`,
    frameId: labelOf(view, on.frameId) === undefined ? targetFrame(note, view) : on.frameId,
  };
}
