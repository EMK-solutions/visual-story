'use client';

import { useMemo } from 'react';
import { layoutOfVersion, stagingAt, stagingOfScene } from '@/lib/story-format';
import { sceneStats } from '@/lib/storyboard-scenes';
import { scenesOfVersion } from '@/lib/version-scenes';
import { shapeChangeOf, type ShapeChange } from './change-words';
import type { LoadedBoard } from './loaded-board';
import type { BandEntry, ReviewScript, SceneMark } from './review-scenes';
import { sceneChange, type SceneChange } from './scene-change';

/** What changed since a version was made, for the bar above its frames and the *Script* tab. */
export interface ScriptChange {
  /** What the bar says. */
  words: string;
  /** False: the scene shown did not change, another one did. */
  isShown: boolean;
  /** The whole story has another shape: there is nothing to show of a single scene. */
  isNewShape: boolean;
  /** Of the scene shown; null: that one did not change, or everything did. */
  change: SceneChange | null;
  /** To Create with only the scene shown ticked; with another shape, all scenes with words. */
  onCreateAgain: () => void;
}

const BAR_WORDS = {
  'script-changed': 'The script of this scene changed after these key frames were made.',
  'layout-changed': 'The layout of this scene changed after these key frames were made.',
} as const satisfies Partial<Record<SceneMark, string>>;

/** The change of a story in another shape: the same on every scene. */
function newShape({ from, to }: ShapeChange, script: ReviewScript): ScriptChange {
  return {
    words: `The story is ${to} now. These key frames are ${from}, so all scenes have to be made again.`,
    isShown: true,
    isNewShape: true,
    change: null,
    onCreateAgain: () => script.onCreate(script.scenes.filter((scene) => sceneStats(scene).segments.length > 0).map(({ id }) => id)),
  };
}

/** The scenes of the band that changed, each with what the bar says of it. */
function changedScenes(entries: readonly BandEntry[]): { sceneId: string; scriptSceneId: string | null; words: string }[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== 'scene' || entry.mark === null || entry.mark === 'removed') return [];
    return [{ sceneId: entry.scene.sceneId, scriptSceneId: entry.scriptSceneId, words: BAR_WORDS[entry.mark] }];
  });
}

/** What changed since the version was made; null when nothing did. The same object while the time runs. */
export function useScriptChange({ version, project }: LoadedBoard, entries: readonly BandEntry[], script: ReviewScript | undefined, shownSceneId: string | undefined): ScriptChange | null {
  return useMemo(() => {
    if (!script) return null;
    const shape = shapeChangeOf(version, script.format);
    if (shape !== null) return newShape(shape, script);
    const changed = changedScenes(entries);
    const first = changed[0];
    if (first === undefined) return null;
    const shown = changed.find(({ sceneId }) => sceneId === shownSceneId);
    const scene = script.scenes.find(({ id }) => id === shown?.scriptSceneId);
    const made = scenesOfVersion(version, project)?.find(({ answerSceneId }) => answerSceneId === shownSceneId);
    const change = scene && made ? sceneChange(scene, made, version.input.script.segments, { before: stagingAt(layoutOfVersion(version), made.first), now: stagingOfScene(scene, script.format) }) : null;
    return { words: (shown ?? first).words, isShown: change !== null, isNewShape: false, change, onCreateAgain: () => scene && script.onCreate([scene.id]) };
  }, [version, project, entries, script, shownSceneId]);
}
