import { describe, expect, it } from 'vitest';
import { compileScript, type StoryScript } from '../verbs/script';
import { resolveTimeline, speechAt, stateAt } from '../timeline';
import type { HoldSegment, Project, ProjectVoice, TimelineSegment } from '../types';
import { withoutVoice } from '../voice/project-voice';
import { MOVE_SHARE } from '../voice/retime';
import { nameOf, testStory, voiceOf, withSegments, withVoice, type TestBeat } from './voice-helpers';

const THREE: TestBeat[] = [
  { id: 'b1', shot: 'a', text: 'One.' },
  { id: 'b2', shot: 'b', text: 'Two.' },
  { id: 'b3', shot: 'c', text: 'Three.' },
];

const timed = (project: Project, voice: ProjectVoice) => resolveTimeline(withVoice(project, voice));
/** Name, start and end of every segment, rounded for reading. */
const spans = (project: Project, voice: ProjectVoice) =>
  timed(project, voice).segments.map((each) => [nameOf(each), round(each.startSeconds), round(each.startSeconds + each.durationSeconds)]);
const round = (value: number): number => Math.round(value * 1000) / 1000;
const shapeOf = (segments: readonly TimelineSegment[]) => segments.map(({ startSeconds: _start, durationSeconds: _length, ...rest }) => rest);

function expectWhole(project: Project, voice: ProjectVoice): void {
  const { segments, durationSeconds } = timed(project, voice);
  expect(shapeOf(segments)).toEqual(shapeOf(resolveTimeline(project).segments));
  expect(segments[0].startSeconds).toBe(0);
  segments.forEach((segment, index) => {
    expect(segment.durationSeconds).toBeGreaterThanOrEqual(0);
    expect(segment.startSeconds + segment.durationSeconds).toBeCloseTo(segments[index + 1]?.startSeconds ?? durationSeconds, 9);
  });
  expect(durationSeconds).toBe(voice.durationSeconds);
}

describe('the timeline with a voice', () => {
  it('starts each move where the voice says, and holds until the next one', () => {
    const story = testStory(THREE);
    const voice = voiceOf(20, { b1: 0, b2: 5, b3: 12.5 });
    expect(spans(story, voice)).toEqual([['b1', 0, 5], ['a>b', 5, 6], ['b2', 6, 12.5], ['b>c', 12.5, 13.5], ['b3', 13.5, 20]]);
    expectWhole(story, voice);
  });

  it('changes nothing without a voice', () => {
    const story = testStory(THREE);
    expect(resolveTimeline(withoutVoice(withVoice(story, voiceOf(20, { b1: 0 }))))).toEqual(resolveTimeline(story));
    expect(resolveTimeline(story).durationSeconds).toBe(8);
  });

  it('keeps the segments of a compiled script', () => {
    const script: StoryScript = {
      id: 'small',
      title: 'Small',
      elements: [
        { id: 'one', content: { kind: 'text', text: 'One' } },
        { id: 'two', content: { kind: 'text', text: 'Two' } },
      ],
      scenes: [
        {
          title: 'Only',
          steps: [
            { verb: 'place', picture: { body: { layout: 'center', items: ['one'] } }, lines: ['One.'] },
            { verb: 'place', picture: { body: { layout: 'row', items: ['one', 'two'] } }, lines: ['One and two.'] },
          ],
        },
      ],
    };
    const project = compileScript(script);
    const holds = resolveTimeline(project).segments.filter((each) => each.kind === 'hold');
    expectWhole(project, voiceOf(30, Object.fromEntries(holds.map((hold, index) => [nameOf(hold), index * 5]))));
  });
});

describe('special places of a story', () => {
  it('holds once over a scene join', () => {
    const story = testStory([THREE[0], THREE[1], { id: 'join', shot: 'b', scene: 'two' }, { ...THREE[2], scene: 'two' }]);
    const voice = voiceOf(12, { b1: 0, b2: 4, b3: 8 });
    expect(spans(story, voice)).toEqual([['b1', 0, 4], ['a>b', 4, 5], ['b2', 5, 8], ['b>c', 8, 9], ['b3', 9, 12]]);
    expectWhole(story, voice);
  });

  it('has no move between two beats on the same snapshot', () => {
    const story = testStory([THREE[0], { id: 'again', shot: 'a', text: 'Still.' }, THREE[1]]);
    const voice = voiceOf(9, { b1: 0, again: 3, b2: 6 });
    expect(spans(story, voice)).toEqual([['b1', 0, 3], ['again', 3, 6], ['a>b', 6, 7], ['b2', 7, 9]]);
    expectWhole(story, voice);
  });

  it('gives one transition a length per use, also on a return', () => {
    const story = testStory([THREE[0], THREE[1], { id: 'back', shot: 'a', text: 'Back.' }, { id: 'b4', shot: 'b', text: 'Again.' }]);
    const voice = voiceOf(8, { b1: 0, b2: 2, back: 4, b4: 7.5 });
    const uses = timed(story, voice).segments.filter((each) => nameOf(each) === 'a>b');
    expect(uses.map((each) => each.durationSeconds)).toEqual([1, expect.closeTo(0.45, 9)]);
    expectWhole(story, voice);
  });

  it('shortens all legs of a move together', () => {
    const story = testStory(THREE.slice(0, 2), { 'a>b': { durationSeconds: 1, via: [{ snapshotId: 'x', durationSeconds: 3 }] } });
    const voice = voiceOf(6, { b1: 0, b2: 4 });
    expect(spans(story, voice)).toEqual([['b1', 0, 4], ['a>b__x', 4, 5.35], ['a>b', 5.35, 5.8], ['b2', 5.8, 6]]);
    expectWhole(story, voice);
  });

  it('counts a still that is not listed as part of the next move', () => {
    const story = testStory([THREE[0], { id: 'mid', shot: 'x', seconds: 0.5, isInterim: true }, THREE[1]]);
    const voice = voiceOf(20, { b1: 0, b2: 5 });
    expect(spans(story, voice)).toEqual([['b1', 0, 5], ['a>x', 5, 6], ['mid', 6, 6.5], ['x>b', 6.5, 7.5], ['b2', 7.5, 20]]);
    expectWhole(story, voice);
  });

  it('ends a move that is longer than its beat at 90% of it', () => {
    const story = testStory(THREE, { 'a>b': { durationSeconds: 5 } });
    expect(MOVE_SHARE).toBe(0.9);
    expect(spans(story, voiceOf(10, { b1: 0, b2: 2, b3: 4 })).slice(1, 3)).toEqual([['a>b', 2, 3.8], ['b2', 3.8, 4]]);
  });

  it('ends a tilt that has little time at its whole angle', () => {
    const project = compileScript({ id: 'tipping', elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe' } }], start: { show: ['europe'], line: 'Here is Europe.' }, scenes: [{ title: 'Only', steps: [{ verb: 'tilt', map: 'europe', line: 'A closer look.' }, { verb: 'tilt', map: 'europe', to: 0, line: 'Flat.' }] }] });
    const [first, second, third] = resolveTimeline(project).segments.filter((each) => each.kind === 'hold').map(nameOf) as [string, string, string];
    const spoken = withVoice(project, voiceOf(12, { [first]: 0, [second]: 4, [third]: 5 }));
    const tipping = resolveTimeline(spoken).segments.find((each) => each.kind === 'transition')!;
    expect(tipping.durationSeconds).toBeCloseTo(0.9, 9);
    const tiltAt = (share: number) => stateAt(spoken, tipping.startSeconds + tipping.durationSeconds * share).elements.find(({ elementId }) => elementId === 'europe')!.tilt ?? 0;
    expect(tiltAt(0.5)).toBeGreaterThan(5);
    expect([tiltAt(0), tiltAt(1), tiltAt(1.05)]).toEqual([0, 45, 45]);
  });

  it('allows a beat without length', () => {
    const story = testStory(THREE);
    const voice = voiceOf(10, { b1: 0, b2: 4, b3: 4 });
    expect(spans(story, voice)).toEqual([['b1', 0, 4], ['a>b', 4, 4], ['b2', 4, 4], ['b>c', 4, 5], ['b3', 5, 10]]);
    expectWhole(story, voice);
    expect(() => stateAt(withVoice(story, voice), 4)).not.toThrow();
  });
});

describe('a voice that does not fit', () => {
  const story = testStory(THREE);

  it('skips unknown and repeated beats', () => {
    const voice: ProjectVoice = { durationSeconds: 10, beats: [{ beatId: 'nope', startSeconds: 1 }, { beatId: 'b2', startSeconds: 3 }, { beatId: 'b2', startSeconds: 5 }, { beatId: 'b3', startSeconds: 6 }] };
    expect(timed(story, voice)).toEqual(timed(story, voiceOf(10, { b1: 0, b2: 3, b3: 6 })));
  });

  it('counts the first and the last hold as listed', () => {
    expect(spans(story, voiceOf(10, { b2: 3 }))).toEqual([['b1', 0, 3], ['a>b', 3, 4], ['b2', 4, 10], ['b>c', 10, 10], ['b3', 10, 10]]);
    expect(timed(story, voiceOf(10, { b1: 2, b2: 3 })).segments[0].startSeconds).toBe(0);
    expectWhole(story, voiceOf(10, { b2: 3 }));
  });

  it('holds the first picture when no beat is listed', () => {
    expect(spans(story, { durationSeconds: 10, beats: [] })[0]).toEqual(['b1', 0, 10]);
    expectWhole(story, { durationSeconds: 10, beats: [] });
    expect(spans(testStory([THREE[0]]), { durationSeconds: 10, beats: [] })).toEqual([['b1', 0, 10]]);
  });

  it('never goes back in time or past the end', () => {
    expectWhole(story, voiceOf(10, { b1: 0, b2: 7, b3: 5 }));
    expectWhole(story, voiceOf(10, { b1: 0, b2: 7, b3: 50 }));
  });
});

describe('the picture at a time', () => {
  const story = testStory(THREE);
  const first = withVoice(story, voiceOf(20, { b1: 0, b2: 5, b3: 12 }));

  it('is the same whether the story plays or is sought', () => {
    const times = Array.from({ length: 41 }, (_, index) => index / 2);
    const played = new Map(times.map((time) => [time, stateAt(first, time)]));
    for (const time of times.map((_, index) => times[(index * 17) % times.length])) expect(stateAt(first, time)).toEqual(played.get(time));
  });

  it('follows only the second voice when it takes the place of the first', () => {
    const voice = voiceOf(9, { b1: 0, b2: 2, b3: 6 });
    for (const time of [0, 2.5, 4, 6.5, 9]) expect(stateAt({ ...first, voice }, time)).toEqual(stateAt(withVoice(story, voice), time));
  });
});

describe('a beat with several speech segments and a voice made by hand', () => {
  const story = withSegments(testStory(THREE), 'b2', ['And more.', 'And more still.'], 2);
  const voiceWith = (more?: number[]): ProjectVoice => {
    const { beats, durationSeconds } = voiceOf(20, { b1: 0, b2: 5, b3: 12 });
    return { durationSeconds, beats: beats.map((beat) => (beat.beatId === 'b2' && more ? { ...beat, more: more.map((startSeconds) => ({ startSeconds })) } : beat)) };
  };
  /** The hold of `b2`, after checks that hold for every voice. */
  function stayOf(voice: ProjectVoice, project = story): HoldSegment {
    const { segments } = timed(project, voice);
    const holds = segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');
    expect(holds.map(({ beatId }) => beatId)).toEqual(['b1', 'b2', 'b3']);
    for (const { startSeconds, durationSeconds } of segments) {
      expect(Number.isFinite(startSeconds)).toBe(true);
      expect(Number.isFinite(durationSeconds) && durationSeconds >= 0).toBe(true);
    }
    for (let time = 0; time <= voice.durationSeconds; time += 0.5) expect(() => [stateAt(withVoice(project, voice), time), speechAt(withVoice(project, voice), time)]).not.toThrow();
    return holds[1];
  }

  it('takes the starts of the further segments from the voice', () => {
    expect(stayOf(voiceWith([7, 9]))).toMatchObject({ startSeconds: 6, durationSeconds: 6, moreStartSeconds: [7, 9] });
    const project = withVoice(story, voiceWith([7, 9]));
    expect([5.5, 6.9, 7, 9, 12.5].map((time) => speechAt(project, time)?.text)).toEqual(['Two.', 'Two.', 'And more.', 'And more still.', 'Three.']);
  });

  it('starts them at the end of the beat when the voice does not say', () => {
    expect(stayOf(voiceWith())).toMatchObject({ startSeconds: 6, durationSeconds: 6, moreStartSeconds: [12, 12] });
    expect(stayOf(voiceWith([7]))).toMatchObject({ moreStartSeconds: [7, 12] });
  });

  it('keeps starts outside the beat within it', () => {
    expect(stayOf(voiceWith([1, 50]))).toMatchObject({ startSeconds: 5, durationSeconds: 7, moreStartSeconds: [5, 12] });
    expect(stayOf(voiceWith([50, 60]))).toMatchObject({ startSeconds: 6, moreStartSeconds: [12, 12] });
  });

  it('ignores times for segments that the beat does not have', () => {
    const plain = testStory(THREE);
    expect(timed(plain, voiceWith([5.1]))).toEqual(timed(plain, voiceWith()));
  });

  it('keeps the segments of a beat that is not listed in proportion', () => {
    // b2 (6 s) and the moves around it (1 s each) come before b3, in 90% of 8 s.
    const hold = stayOf(voiceOf(20, { b1: 0, b3: 12 }));
    expect(hold).toMatchObject({ startSeconds: expect.closeTo(12.9, 9), durationSeconds: expect.closeTo(5.4, 9) });
    expect(hold.moreStartSeconds).toEqual([expect.closeTo(14.7, 9), expect.closeTo(16.5, 9)]);
  });
});
