import type { OutlineScene, StorylineOutline } from '@visual-flow/story-core';

/** Which scenes the storyline strip and the slider cover. */
export const SCENE_SCOPES = [
  { id: 'all', label: 'All scenes' },
  { id: 'scene', label: 'This scene' },
  { id: 'near', label: 'With neighbours' },
] as const;

export type SceneScope = (typeof SCENE_SCOPES)[number]['id'];

/** A part of the story's time. */
export interface TimeRange {
  startSeconds: number;
  endSeconds: number;
}

/** The scenes shown, as a part of the time, with the positions of their first and last stop in `outline.stops`. */
export interface SceneRange extends TimeRange {
  firstStop: number;
  lastStop: number;
}

const hasStop = (scene: OutlineScene): boolean => scene.beats.some((beat) => beat.isStop);

/** The scenes of a scope around one scene; every scene that has a stop when that one has none. */
function scenesOf(outline: StorylineOutline, sceneId: string | null, scope: SceneScope): readonly OutlineScene[] {
  const scenes = outline.scenes.filter(hasStop);
  const at = scenes.findIndex((scene) => scene.sceneId === sceneId);
  if (scope === 'all' || at < 0) return scenes;
  const around = scope === 'near' ? 1 : 0;
  return scenes.slice(Math.max(0, at - around), at + around + 1);
}

/**
 * The part of the story a scope covers. After an earlier scene it starts where its first picture is held: the move
 * into that picture still belongs to the scene before. All scenes are the whole story. Pure.
 */
export function sceneRange(outline: StorylineOutline, sceneId: string | null, scope: SceneScope): SceneRange {
  const scenes = scenesOf(outline, sceneId, scope);
  const ids = new Set(scenes.map((scene) => scene.sceneId));
  const firstStop = Math.max(0, outline.stops.findIndex((stop) => ids.has(stop.sceneId)));
  const lastStop = outline.stops.findLastIndex((stop) => ids.has(stop.sceneId));
  const isFirst = firstStop === 0;
  const isLast = lastStop === outline.stops.length - 1;
  return {
    startSeconds: isFirst ? 0 : (outline.stops[firstStop]?.startSeconds ?? 0),
    endSeconds: isLast ? outline.durationSeconds : (scenes.at(-1)?.endSeconds ?? outline.durationSeconds),
    firstStop,
    lastStop,
  };
}

/** Where a moment stands in a range, from 0 to 1; outside it at the nearer end. */
export function shareOf({ startSeconds, endSeconds }: TimeRange, seconds: number): number {
  const length = endSeconds - startSeconds;
  return length > 0 ? Math.min(1, Math.max(0, (seconds - startSeconds) / length)) : 0;
}
