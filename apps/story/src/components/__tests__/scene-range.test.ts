import type { OutlineBeat, StorylineOutline } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { sceneRange, shareOf, type SceneScope } from '../scene-range';

/** One scene of two stops per entry; each stop is held for 2 seconds after a move of 1 second. */
function outlineOf(sceneIds: readonly string[]): StorylineOutline {
  const beat = (sceneId: string, at: number): OutlineBeat => ({
    beatId: `b${at}`, sceneId, snapshotId: `f${at}`, title: `f${at}`, kind: 'key', startSeconds: at * 3, durationSeconds: 2, joined: false, isStop: true,
  });
  const scenes = sceneIds.map((sceneId, index) => ({
    sceneId, title: sceneId, startSeconds: index === 0 ? 0 : index * 6 - 1, endSeconds: index * 6 + 5, beats: [beat(sceneId, index * 2), beat(sceneId, index * 2 + 1)],
  }));
  return { durationSeconds: sceneIds.length * 6 - 1, scenes, stops: scenes.flatMap(({ beats }) => beats), passes: [] };
}
const STORY = outlineOf(['a', 'b', 'c', 'd']);

describe('sceneRange', () => {
  it.each<[SceneScope, string, number, number, number, number]>([
    ['all', 'b', 0, 23, 0, 7],
    ['scene', 'a', 0, 5, 0, 1],
    ['scene', 'b', 6, 11, 2, 3],
    ['scene', 'd', 18, 23, 6, 7],
    ['near', 'a', 0, 11, 0, 3],
    ['near', 'b', 0, 17, 0, 5],
    ['near', 'c', 6, 23, 2, 7],
    ['near', 'd', 12, 23, 4, 7],
  ])('covers with %s around scene %s the time from %i to %i', (scope, sceneId, startSeconds, endSeconds, firstStop, lastStop) => {
    expect(sceneRange(STORY, sceneId, scope)).toEqual({ startSeconds, endSeconds, firstStop, lastStop });
  });

  it.each<SceneScope>(['all', 'scene', 'near'])('is the whole story with %s for its only scene', (scope) => {
    expect(sceneRange(outlineOf(['a']), 'a', scope)).toEqual({ startSeconds: 0, endSeconds: 5, firstStop: 0, lastStop: 1 });
  });

  it('is the whole story for a scene it does not have', () => {
    expect(sceneRange(STORY, 'x', 'scene')).toEqual(sceneRange(STORY, null, 'all'));
  });
});

describe('shareOf', () => {
  it('stays inside the range', () => {
    const range = { startSeconds: 2, endSeconds: 6 };
    expect([0, 2, 3, 6, 9].map((seconds) => shareOf(range, seconds))).toEqual([0, 0, 0.25, 1, 1]);
    expect(shareOf({ startSeconds: 0, endSeconds: 0 }, 1)).toBe(0);
  });
});
