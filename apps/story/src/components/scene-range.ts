import type { OutlineBeat, OutlineScene, StorylineOutline } from '@visual-flow/story-core';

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

/** Only with a voice a beat says when its words begin. */
const hasVoice = (beat: OutlineBeat | undefined): boolean => beat?.enterSeconds !== undefined;

/** A scene that begins with the steps of a reveal begins with the first of them. */
function startOf(scene: OutlineScene | undefined, stop: OutlineBeat | undefined): number {
  if (hasVoice(stop)) return scene?.startSeconds ?? 0;
  const first = scene?.beats[0];
  return (first?.kind === 'interim' ? first.startSeconds : stop?.startSeconds) ?? 0;
}

function endOf(scene: OutlineScene | undefined): number | undefined {
  const last = scene?.beats.at(-1);
  return (hasVoice(last) ? last?.restSeconds : undefined) ?? scene?.endSeconds;
}

/**
 * The part of the story a scope covers. After an earlier scene it starts where its first picture is held: the move
 * into that picture still belongs to the scene before. With a voice it starts at its first word, which is said during
 * that move, and before a later scene it ends just before the next picture would show. All scenes are the whole story. Pure.
 */
export function sceneRange(outline: StorylineOutline, sceneId: string | null, scope: SceneScope): SceneRange {
  const scenes = scenesOf(outline, sceneId, scope);
  const ids = new Set(scenes.map((scene) => scene.sceneId));
  const firstStop = Math.max(0, outline.stops.findIndex((stop) => ids.has(stop.sceneId)));
  const lastStop = outline.stops.findLastIndex((stop) => ids.has(stop.sceneId));
  const isFirst = firstStop === 0;
  const isLast = lastStop === outline.stops.length - 1;
  return {
    startSeconds: isFirst ? 0 : startOf(scenes[0], outline.stops[firstStop]),
    endSeconds: isLast ? outline.durationSeconds : (endOf(scenes.at(-1)) ?? outline.durationSeconds),
    firstStop,
    lastStop,
  };
}

/** Where a moment stands in a range, from 0 to 1; outside it at the nearer end. */
export function shareOf({ startSeconds, endSeconds }: TimeRange, seconds: number): number {
  const length = endSeconds - startSeconds;
  return length > 0 ? Math.min(1, Math.max(0, (seconds - startSeconds) / length)) : 0;
}
