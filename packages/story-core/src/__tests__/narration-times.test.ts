import { describe, expect, it } from 'vitest';
import type { StoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { LONG_STILL_SECONDS, MIN_SECONDS_PER_ITEM, stepTimes, timeHints } from '../verbs/narration-times';
import { specOf } from './spec-helpers';

/** Like `specOf`, with " | " between the segments of one say line. */
function segmentsOf(...snapshots: string[]): StoryboardSpec {
  const spec = specOf(...snapshots);
  const scenes = spec.scenes.map((scene) => ({ ...scene, snapshots: scene.snapshots.map((snapshot) => ({ ...snapshot, say: snapshot.say.map((line) => line.replace(/ \| /g, '\n')) })) }));
  const read = { ...spec, scenes };
  expect(compileStoryboardSpec(read).issues).toEqual([]);
  return read;
}

const newItems = (...snapshots: string[]): number[] => stepTimes(segmentsOf(...snapshots), []).map((step) => step.newItems);
const ROOMS = 'items: Arrival (star), Beds (bed)\nsay: One. / Two.';

describe('stepTimes', () => {
  it('adds up the segments of each list, counted through the story', () => {
    const spec = segmentsOf('items: Arrival (star), Beds (bed)\nsay: One. / Two. | Three.', 'items: Ward (heart)\nsay: Four.');
    expect(stepTimes(spec, [1, 2, 3.5, 4])).toEqual([
      { where: '1.1', segments: [1], seconds: 1, moveSeconds: 1, newItems: 1 },
      { where: '1.1', segments: [2, 3], seconds: 5.5, moveSeconds: 2, newItems: 1 },
      { where: '1.2', segments: [4], seconds: 4, moveSeconds: 4, newItems: 1 },
    ]);
  });

  it('counts one new item per list one by one, and all of them in the one list of together', () => {
    expect(newItems('items: A, B, C\nsay: One. / Two. / Three.')).toEqual([1, 1, 1]);
    expect(newItems('items: A, B, C\nreveal: together\nsay: All.')).toEqual([3]);
  });

  it('counts a box with all that comes with it', () => {
    const boxes = 'layout: row\nitems: Box [X, Y], Other [Z]\nlook: container';
    expect(newItems(`${boxes}\nsay: One. / Two.`)).toEqual([3, 2]);
    expect(newItems(`${boxes}\nsay: Box. / X. / Y. / Other. / Z.`)).toEqual([1, 1, 1, 1, 1]);
  });

  it('counts no item in the list about a new main', () => {
    expect(newItems('layout: ring\nmain: Hub (star)\nitems: A, B\nsay: The hub. / One. / Two.')).toEqual([0, 1, 1]);
  });

  it('counts nothing in the list for a camera move, nor in a highlight', () => {
    expect(newItems(ROOMS, 'via: zoom into Beds\nitems: Ward (heart), Nurse (user)\nsay: Go there. / One. / Two.')).toEqual([1, 1, 0, 1, 1]);
    expect(newItems(ROOMS, 'via: zoom into Beds\nitems: Ward (heart), Nurse (user)\nreveal: together\nsay: Go there. / Both.')).toEqual([1, 1, 0, 2]);
    expect(newItems(ROOMS, 'items: Beds\nothers: dim\nsay: Look here.')).toEqual([1, 1, 0]);
  });
});

describe('timeHints', () => {
  it('tell of several new items in too little time, by the first segment alone', () => {
    const spec = segmentsOf(ROOMS, 'items: A, B, C, D\nreveal: together\nsay: All of them. | And more.');
    const limit = 4 * MIN_SECONDS_PER_ITEM;
    expect(timeHints(spec, [1, 1, limit, 1])).toEqual([]);
    expect(timeHints(spec, [1, 1, limit - 0.1, 9])).toEqual(['1.2: 4 new items appear in 1.9 s (segment 3); show fewer, or give them a list each']);
  });

  it('say nothing of one new item, however short', () => {
    expect(timeHints(segmentsOf(ROOMS), [0.1, 0.1])).toEqual([]);
  });

  it('tell of a picture that stands still for long', () => {
    const spec = segmentsOf(ROOMS, 'items: A\nsay: One. | Two. | Three.');
    expect(timeHints(spec, [1, 1, 5, 5, LONG_STILL_SECONDS - 10])).toEqual([]);
    expect(timeHints(spec, [1, 1, 5, 5, LONG_STILL_SECONDS - 9.9])).toEqual([expect.stringContaining('stands still for 15.1 s')]);
    expect(timeHints(spec, [1, 1, 5, 5, 8])).toEqual(['1.2: the picture stands still for 18 s (segments 3 to 5); show something new in between, such as another key snapshot or a highlight']);
    expect(timeHints(segmentsOf('items: A\nsay: One.'), [LONG_STILL_SECONDS + 5])).toEqual([]);
  });

  it('tell of a key snapshot without a list', () => {
    expect(timeHints(segmentsOf(ROOMS, 'items: Beds\nothers: dim\nsay: Look here.', 'items: Arrival, Beds'), [2, 2, 2])).toEqual(['1.3 has no segment, and the voice does not wait for it; give it one, or leave it out']);
  });
});
