import { stillTime, storylineOutline, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { isHeldAt, moveStart, reviewStops, stopIndexAt, type ReviewStop } from '../review-time';
import { PARCEL_PROJECT } from './parcel-versions';

const PROJECT = PARCEL_PROJECT as Project;
const STOPS = reviewStops(PROJECT);
const [first, second] = STOPS;
const last = STOPS[STOPS.length - 1]!;
const MOVE = (first!.endSeconds + second!.startSeconds) / 2;

/** The parcel with a second speech segment on the beat of its second frame. */
function withTwoSegments(): Project {
  const { story, speech } = PROJECT;
  const scenes = Object.fromEntries(
    Object.entries(story.scenes).map(([id, scene]) => [
      id,
      { ...scene, beats: scene.beats.map((beat) => (beat.snapshotId === 'p2' ? { ...beat, moreSegmentIds: ['s99'] } : beat)) },
    ]),
  );
  const more = { ...speech.segments[0]!, id: 's99', text: 'And it goes on for a while after that.' };
  return { ...PROJECT, speech: { ...speech, segments: [...speech.segments, more] }, story: { ...story, scenes } };
}

describe('reviewStops', () => {
  it('has one stop per key frame, held as the outline says, resting at the start of the hold', () => {
    const outline = storylineOutline(PROJECT).stops;
    expect(STOPS.map((stop) => stop.frameId)).toEqual(['p1', 'p2', 'p3', 'p4']);
    STOPS.forEach((stop, index) => {
      expect(stop.startSeconds).toBe(outline[index]!.startSeconds);
      expect(stop.endSeconds).toBeCloseTo(outline[index]!.startSeconds + outline[index]!.durationSeconds);
      expect(stop.stillSeconds).toBe(stillTime(outline[index]!));
    });
  });

  it('rests a frame with two speech segments at the start of its hold, so Play speaks all of it', () => {
    const [, plain] = STOPS;
    const [, long] = reviewStops(withTwoSegments());
    expect(long!.endSeconds - long!.startSeconds).toBeGreaterThan(plain!.endSeconds - plain!.startSeconds);
    expect(long!.stillSeconds - long!.startSeconds).toBeLessThan(0.1);
  });
});

describe('stopIndexAt and isHeldAt', () => {
  it('finds the last stop whose hold has started', () => {
    expect(stopIndexAt(STOPS, -1)).toBe(0);
    expect(stopIndexAt(STOPS, second!.startSeconds)).toBe(1);
    expect(stopIndexAt(STOPS, second!.startSeconds + 0.5)).toBe(1);
    expect(stopIndexAt(STOPS, MOVE)).toBe(0);
    expect(stopIndexAt(STOPS, last.endSeconds)).toBe(STOPS.length - 1);
    expect(stopIndexAt([], 1)).toBe(-1);
  });

  it('counts both ends of a hold, and no move', () => {
    expect(isHeldAt(STOPS, second!.startSeconds)).toBe(true);
    expect(isHeldAt(STOPS, second!.endSeconds)).toBe(true);
    expect(isHeldAt(STOPS, MOVE)).toBe(false);
  });
});

describe('moveStart', () => {
  it('starts shortly before the hold before ends', () => {
    expect(moveStart(STOPS, 1)).toBeCloseTo(first!.endSeconds - 0.4);
  });

  it('never starts before that frame\'s still', () => {
    const short: ReviewStop[] = [
      { frameId: 'a', sceneId: 's', startSeconds: 0, endSeconds: 0.2, stillSeconds: 0.05 },
      { frameId: 'b', sceneId: 's', startSeconds: 1, endSeconds: 2, stillSeconds: 1.05 },
    ];
    expect(moveStart(short, 1)).toBe(0.05);
  });
});
