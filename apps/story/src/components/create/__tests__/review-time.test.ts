import { stillTime, storylineOutline, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { isHeldAt, moveStart, reviewOutline, reviewStops, stopIndexAt, type ReviewStop } from '../review-time';
import { PARCEL_PROJECT } from './parcel-versions';
import { VOICED_PARCEL, voicedParcel } from './voiced-parcel';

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

describe('the time line with a voice', () => {
  const frames = (stops: readonly { snapshotId: string; sceneId: string }[]) => stops.map(({ snapshotId, sceneId }) => [snapshotId, sceneId]);
  /** The parcel with other words for one speech segment. */
  const saying = (id: string, text: string): Project => ({
    ...PROJECT,
    speech: { ...PROJECT.speech, segments: PROJECT.speech.segments.map((segment) => (segment.id === id ? { ...segment, text } : segment)) },
  });
  /** The parcel in which one frame is only a step on the way. */
  const withInterim = (frameId: string): Project => ({
    ...PROJECT,
    story: { ...PROJECT.story, snapshots: PROJECT.story.snapshots.map((snapshot) => (snapshot.id === frameId ? { ...snapshot, kind: 'interim' as const } : snapshot)) },
  });
  const ACROSS = saying('s2', '');
  const STORIES: [string, Project][] = [
    ['a line for every frame', PROJECT],
    ['a line that runs across a frame', ACROSS],
    ['an interim picture in a scene', withInterim('p3')],
    ['an interim picture at the end of a scene', withInterim('p2')],
  ];

  it('runs across from a frame that a step of the player passes, because its line is not over there', () => {
    expect(storylineOutline(voicedParcel(ACROSS)).stops.map((stop) => stop.snapshotId)).toEqual(['p2', 'p3', 'p4']);
  });

  it.each(STORIES)('has the same frames in the same positions, with %s', (_, project) => {
    expect(frames(reviewOutline(voicedParcel(project)).stops)).toEqual(frames(storylineOutline(project).stops));
  });

  it.each(STORIES)('gives each frame the time from its first word, with %s', (_, project) => {
    const voiced = voicedParcel(project);
    const stops = reviewStops(voiced);
    const sceneStarts = new Map(reviewOutline(voiced).scenes.map((scene) => [scene.sceneId, scene.startSeconds]));
    expect(stops[0]!.enterSeconds).toBe(0);
    stops.forEach((stop, index) => {
      const before = stops[index - 1];
      if (before) {
        expect(stop.enterSeconds).toBe(Math.max(before.endSeconds, sceneStarts.get(stop.sceneId)!));
        expect(stopIndexAt(stops, stop.enterSeconds! - 0.01)).toBe(index - 1);
      }
      expect(stop.enterSeconds).toBeLessThanOrEqual(stop.startSeconds);
      expect([stop.enterSeconds!, stop.stillSeconds, stop.restSeconds!].map((seconds) => stopIndexAt(stops, seconds))).toEqual([index, index, index]);
      expect(moveStart(stops, index)).toBe(stop.enterSeconds);
    });
  });

  it('leaves what an interim picture at the end of a scene says to that scene', () => {
    const outline = reviewOutline(voicedParcel(withInterim('p2')));
    const [one, three] = reviewStops(voicedParcel(withInterim('p2')));
    expect(three!.enterSeconds).toBe(outline.scenes[0]!.endSeconds);
    expect(three!.enterSeconds).toBeGreaterThan(one!.endSeconds);
  });

  it('enters a frame when its first word is about to be said', () => {
    const starts = VOICED_PARCEL.voice!.beats.map((beat) => beat.startSeconds);
    reviewStops(VOICED_PARCEL).forEach((stop, index) => expect(stop.enterSeconds).toBeCloseTo(starts[index]!));
  });

  it('is the outline of the story without a voice, with no time of words', () => {
    expect(reviewOutline(PROJECT)).toEqual(storylineOutline(PROJECT));
    for (const stop of reviewStops(withTwoSegments())) expect(Object.keys(stop)).toEqual(['frameId', 'sceneId', 'startSeconds', 'endSeconds', 'stillSeconds']);
  });
});
