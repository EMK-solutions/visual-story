'use client';

import { useMemo } from 'react';
import { scenesOfVersion } from '@/lib/version-scenes';
import type { LoadedBoard } from './loaded-board';
import type { BandEntry, ReviewScript } from './review-scenes';
import { sceneChange, type SceneChange } from './scene-change';

/** The script changes of a version that has at least one changed scene. */
export interface ScriptChange {
  /** Of the scene shown; null: that one did not change. */
  change: SceneChange | null;
  /** To Create with only the scene shown ticked. */
  onCreateAgain: () => void;
}

/** What changed in the script of the scene shown; null for a version without a changed scene. The same object while the time runs. */
export function useScriptChange({ version, project }: LoadedBoard, entries: readonly BandEntry[], script: ReviewScript | undefined, shownSceneId: string | undefined): ScriptChange | null {
  return useMemo(() => {
    const changed = entries.flatMap((entry) => (entry.kind === 'scene' && entry.mark === 'script-changed' ? [entry] : []));
    if (!script || changed.length === 0) return null;
    const sceneId = changed.find((entry) => entry.scene.sceneId === shownSceneId)?.scriptSceneId;
    const scene = script.scenes.find(({ id }) => id === sceneId);
    const made = scenesOfVersion(version, project)?.find(({ answerSceneId }) => answerSceneId === shownSceneId);
    return {
      change: scene && made ? sceneChange(scene, made, version.input.script.segments) : null,
      onCreateAgain: () => scene && script.onCreate([scene.id]),
    };
  }, [version, project, entries, script, shownSceneId]);
}
