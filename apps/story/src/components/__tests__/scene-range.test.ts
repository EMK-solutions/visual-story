import type { OutlineBeat, StorylineOutline } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { reviewOutline, stopIndexAt, stopsOfOutline } from '../create/review-time';
import { sceneRange, shareOf, type SceneScope } from '../scene-range';
import { voiceDemo } from '../voice-demos';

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

describe('sceneRange with a voice', () => {
  const PROJECT = voiceDemo('voice-clean-read');
  const OUTLINE = reviewOutline(PROJECT);
  const STOPS = stopsOfOutline(OUTLINE);
  const [first, second, third, last] = OUTLINE.scenes;
  const rangeOf = (sceneId: string) => sceneRange(OUTLINE, sceneId, 'scene');

  it('starts a middle scene at its first word, before its picture stands', () => {
    const { startSeconds, firstStop } = rangeOf(second!.sceneId);
    const spoken = PROJECT.voice!.beats.find((beat) => beat.beatId === second!.beats[0]!.beatId)!;
    expect(startSeconds).toBeCloseTo(spoken.startSeconds);
    expect(startSeconds).toBeLessThan(STOPS[firstStop]!.startSeconds);
    expect(stopIndexAt(STOPS, startSeconds)).toBe(firstStop);
  });

  it('ends a middle scene before the next frame shows', () => {
    const { endSeconds, lastStop } = rangeOf(second!.sceneId);
    expect(endSeconds).toBe(second!.beats.at(-1)!.restSeconds);
    expect(endSeconds).toBeLessThan(third!.startSeconds);
    expect(stopIndexAt(STOPS, endSeconds)).toBe(lastStop);
  });

  it('starts the first scene at 0, ends the last one with the story, and covers all of it with all', () => {
    expect(rangeOf(first!.sceneId)).toMatchObject({ startSeconds: 0, endSeconds: first!.beats.at(-1)!.restSeconds, firstStop: 0 });
    expect(rangeOf(last!.sceneId)).toMatchObject({ startSeconds: last!.startSeconds, endSeconds: OUTLINE.durationSeconds, lastStop: STOPS.length - 1 });
    expect(sceneRange(OUTLINE, second!.sceneId, 'all')).toEqual({ startSeconds: 0, endSeconds: OUTLINE.durationSeconds, firstStop: 0, lastStop: STOPS.length - 1 });
  });

  it('ends a scene without a voice at its end, also when its last picture has a rest of its own', () => {
    const scenes = STORY.scenes.map((scene) => ({ ...scene, beats: scene.beats.map((beat) => ({ ...beat, restSeconds: beat.startSeconds + 1.95 })) }));
    expect(sceneRange({ ...STORY, scenes, stops: scenes.flatMap(({ beats }) => beats) }, 'b', 'scene')).toMatchObject({ startSeconds: 6, endSeconds: 11 });
  });
});

describe('shareOf', () => {
  it('stays inside the range', () => {
    const range = { startSeconds: 2, endSeconds: 6 };
    expect([0, 2, 3, 6, 9].map((seconds) => shareOf(range, seconds))).toEqual([0, 0, 0.25, 1, 1]);
    expect(shareOf({ startSeconds: 0, endSeconds: 0 }, 1)).toBe(0);
  });
});
