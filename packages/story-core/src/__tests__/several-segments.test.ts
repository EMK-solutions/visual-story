import { describe, expect, it } from 'vitest';
import { COUNTING_SECONDS, COUNTING_SHARE, TYPING_SHARE } from '../frame-sample';
import { silences } from '../motion-lint';
import { nextStop, previousStop, stillTime, stopTime, storylineOutline } from '../outline';
import { resolveTimeline, speechAt, stateAt } from '../timeline';
import type { ElementFrameState, ElementState, HoldSegment, Project } from '../types';
import { storyLines } from '../voice/lines';
import { testStory, withSegments } from './voice-helpers';

const holdsOf = (project: Project): HoldSegment[] => resolveTimeline(project).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');

/** Holds at 0–2, 3–9 (segments from 3, 5 and 7 on) and 10–12, with moves of 1 s between them. */
const story = withSegments(
  testStory([
    { id: 'one', shot: 'a', text: 'One.' },
    { id: 'stay', shot: 'b', text: 'Two.' },
    { id: 'last', shot: 'c', text: 'Five.' },
  ]),
  'stay',
  ['Three.', 'Four.'],
  2,
);

describe('the hold of a beat with several speech segments', () => {
  it('is one hold, as long as its segments, and says when each one starts', () => {
    expect(holdsOf(story)).toEqual([
      { kind: 'hold', snapshotId: 'a', speechSegmentId: 's-one', beatId: 'one', sceneId: 'main', startSeconds: 0, durationSeconds: 2 },
      { kind: 'hold', snapshotId: 'b', speechSegmentId: 's-stay', moreSegmentIds: ['s-stay-2', 's-stay-3'], moreStartSeconds: [5, 7], beatId: 'stay', sceneId: 'main', startSeconds: 3, durationSeconds: 6 },
      { kind: 'hold', snapshotId: 'c', speechSegmentId: 's-last', beatId: 'last', sceneId: 'main', startSeconds: 10, durationSeconds: 2 },
    ]);
    expect(resolveTimeline(story).durationSeconds).toBe(12);
  });

  it('gives each segment its estimate, at least 1.5 s', () => {
    // Ten words take 4 s; "Yes." and "No." take the minimum.
    const estimated = withSegments(testStory([{ id: 'b', shot: 'a', text: 'Hm.', seconds: 1 }]), 'b', ['Yes.', 'one two three four five six seven eight nine ten', 'No.']);
    expect(holdsOf(estimated)[0]).toMatchObject({ durationSeconds: 8, moreStartSeconds: [1, 2.5, 6.5] });
  });

  it('leaves both fields out when there are no further segments', () => {
    const [one] = holdsOf(story);
    expect(one).not.toHaveProperty('moreSegmentIds');
    expect(one).not.toHaveProperty('moreStartSeconds');
  });

  it('throws for an unknown further segment, as for an unknown first one', () => {
    const broken: Project = { ...story, speech: { segments: story.speech.segments.filter(({ id }) => id !== 's-stay-3') } };
    expect(() => resolveTimeline(broken)).toThrow('Unknown speech segment "s-stay-3"');
  });
});

describe('speechAt with several speech segments', () => {
  it.each([
    [2.5, 'Two.'],
    [3, 'Two.'],
    [4.999, 'Two.'],
    [5, 'Three.'],
    [6.999, 'Three.'],
    [7, 'Four.'],
    [8.999, 'Four.'],
    [9, 'Five.'],
    [12, 'Five.'],
  ])('at %s s it is "%s"', (time, text) => {
    expect(speechAt(story, time)?.text).toBe(text);
  });

  it('gives the last segment at the end of the story', () => {
    const alone = withSegments(testStory([{ id: 'b', shot: 'a', text: 'One.' }]), 'b', ['Two.', 'Three.'], 2);
    expect(speechAt(alone, 6)?.text).toBe('Three.');
  });
});

describe('step mode on estimated time', () => {
  const outline = storylineOutline(story);
  const [one, stay, last] = outline.stops;

  it('rests at the end of a hold with several segments, so the next step moves at once', () => {
    expect(outline.stops.map(stopTime)).toEqual([0.05, expect.closeTo(8.95, 9), 10.05]);
    expect(outline.stops.map(stillTime)).toEqual([0.05, 3.05, 10.05]);
    expect(nextStop(outline, stopTime(stay))).toBe(last);
    expect(previousStop(outline, stopTime(stay))).toBe(one);
  });

  it('adds nothing to beats with one segment', () => {
    expect(one).not.toHaveProperty('restSeconds');
    expect(last).not.toHaveProperty('restSeconds');
    expect(stay).not.toHaveProperty('enterSeconds');
  });

  it('rests at the very end when the last picture stays', () => {
    expect(stopTime(storylineOutline(withSegments(story, 'last', ['Six.'], 2)).stops[2])).toBe(14);
  });
});

describe('typing and counting with several speech segments', () => {
  /** The dot of the second picture types or counts while its first segment, 3 to 5 s, is said. */
  const entering = (flag: Pick<ElementState, 'typing' | 'counting'>, project = story): Project => ({
    ...project,
    story: {
      ...project.story,
      snapshots: project.story.snapshots.map((still) => (still.id === 'b' ? { ...still, states: { dot: { ...still.states.dot, ...flag } } } : still)),
    },
  });
  const dotAt = (project: Project, time: number): ElementFrameState => stateAt(project, time).elements[0];

  it.each([
    ['typing', 'letters', 2 * TYPING_SHARE],
    // A count takes the same short time in every story, never more than its share of the segment.
    ['counting', 'counted', Math.min(COUNTING_SECONDS, 2 * COUNTING_SHARE)],
  ] as const)('%s is done within the first segment, and nothing changes afterwards', (flag, value, seconds) => {
    const project = entering({ [flag]: true });
    const done = 3 + seconds;
    expect(dotAt(project, 3)[value]).toBe(0);
    expect(dotAt(project, 3 + seconds / 2)[value]).toBeCloseTo(0.5);
    expect(dotAt(project, done - 0.01)[value]).toBeLessThan(1);
    const rest = dotAt(project, done + 0.001);
    expect(rest).not.toHaveProperty(value);
    for (const time of [4.99, 5, 5.5, 7, 8.99]) expect(dotAt(project, time)).toEqual(rest);
  });

  it('shows a text whole when the first segment takes no time', () => {
    const speech = { segments: story.speech.segments.map((segment) => (segment.id === 's-stay' ? { ...segment, durationSeconds: 0 } : segment)) };
    const project = entering({ typing: true, counting: true }, { ...story, speech });
    expect(holdsOf(project)[1]).toMatchObject({ startSeconds: 3, durationSeconds: 4, moreStartSeconds: [3, 5] });
    expect(dotAt(project, 3)).not.toHaveProperty('letters');
    expect(dotAt(project, 3)).not.toHaveProperty('counted');
  });
});

describe('readers of a story with several speech segments', () => {
  it('silences: the whole hold speaks, also when only a further segment has words', () => {
    expect(silences(story, 0.9)).toEqual([
      { snapshotId: 'b', seconds: 3, length: 1 },
      { snapshotId: 'c', seconds: 10, length: 1 },
    ]);
    const quietStart: Project = { ...story, speech: { segments: story.speech.segments.map((segment) => (segment.id === 's-stay' ? { ...segment, text: '' } : segment)) } };
    expect(silences(quietStart, 0.9)).toEqual(silences(story, 0.9));
  });

  it('storyLines: one line per segment, with the beat repeated', () => {
    expect(storyLines(story)).toEqual([
      { beatId: 'one', text: 'One.' },
      { beatId: 'stay', text: 'Two.' },
      { beatId: 'stay', text: 'Three.' },
      { beatId: 'stay', text: 'Four.' },
      { beatId: 'last', text: 'Five.' },
    ]);
  });

  it('a beat that joins two scenes adds no time and no line, whatever its segments', () => {
    const joined = testStory([
      { id: 'one', shot: 'a', text: 'One.', scene: 'first' },
      { id: 'join', shot: 'a', text: 'Again.', scene: 'second' },
      { id: 'two', shot: 'b', text: 'Two.', scene: 'second' },
    ]);
    const more = withSegments(joined, 'join', ['And again.', 'And again.'], 2);
    expect(resolveTimeline(more)).toEqual(resolveTimeline(joined));
    expect(storyLines(more)).toEqual([{ beatId: 'one', text: 'One.' }, { beatId: 'two', text: 'Two.' }]);
  });
});
