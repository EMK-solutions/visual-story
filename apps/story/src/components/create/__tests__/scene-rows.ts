import type { SceneState, SceneStatus } from '@/lib/version-scenes';
import type { CreateSceneRow } from '../create-scenes';

/** Scene `n` of the *Create* page in a state; null: not known. With `frames` it has key frames in the storyboard. */
export function rowOf(n: number, state: SceneState | null, over: Partial<SceneStatus> = {}): CreateSceneRow {
  const sceneId = `scene-${n}`;
  const made = over.frames === undefined ? null : { sceneId, title: `Title ${n}`, shows: '', first: 1, last: 1, answerSceneId: `a${n}` };
  return {
    sceneId,
    number: n,
    title: `Title ${n}`,
    first: state === 'no-words' ? '' : `Words of ${n}.`,
    made: null,
    status: state === null ? null : { sceneId, state, changes: [], segments: 1, made, frames: [], approved: 0, notes: 0, ...over },
  };
}
