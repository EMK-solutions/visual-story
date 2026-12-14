import { describe, expect, it } from 'vitest';
import { nextStop, previousStop, stopTime, storylineOutline, type StorylineOutline } from '../outline';
import type { VoiceBeat } from '../types';
import { compileScript } from '../verbs/script';
import { matchVoice } from '../voice/match';
import { testStory, voiceOf, withSegments, withVoice } from './voice-helpers';

const STORY = testStory([
  { id: 'b1', shot: 'a', text: 'One.' },
  { id: 'mid', shot: 'x', isInterim: true, seconds: 0.5 },
  { id: 'b2', shot: 'b', text: 'Two.' },
  { id: 'join', shot: 'b', scene: 'two' },
  { id: 'b3', shot: 'c', text: 'Three.', scene: 'two' },
]);
const VOICE = voiceOf(16, { b1: 0, b2: 4, b3: 10 });
const voiced = storylineOutline(withVoice(STORY, VOICE));
const beatOf = (outline: StorylineOutline, id: string) => outline.scenes.flatMap((scene) => scene.beats).find((beat) => beat.beatId === id)!;

describe('the outline of a story with a voice', () => {
  it('has no new fields without a voice', () => {
    for (const beat of storylineOutline(STORY).scenes.flatMap((scene) => scene.beats)) {
      expect(beat).not.toHaveProperty('enterSeconds');
      expect(beat).not.toHaveProperty('restSeconds');
    }
  });

  it('rests at the end of each line, and at the very end of the last one', () => {
    expect(voiced.stops.map((stop) => stop.beatId)).toEqual(['b1', 'b2', 'b3']);
    expect(voiced.stops.map((stop) => stop.enterSeconds)).toEqual([0, 4, 10]);
    expect(voiced.stops.map(stopTime)).toEqual([expect.closeTo(3.95, 9), expect.closeTo(9.95, 9), 16]);
  });

  it('gives a still on the way the start of the beat it leads to', () => {
    expect(beatOf(voiced, 'mid').enterSeconds).toBe(4);
  });

  it('gives a joined beat the times of the hold it shares', () => {
    const [joined, own] = [beatOf(voiced, 'join'), beatOf(voiced, 'b2')];
    expect([joined.joined, joined.enterSeconds, joined.restSeconds]).toEqual([true, own.enterSeconds, own.restSeconds]);
  });

  it('rests in the middle of a very short hold', () => {
    const { stops } = storylineOutline(withVoice(STORY, voiceOf(16, { b1: 0, b2: 4, b3: 4.5 })));
    const hold = stops[1];
    expect(hold.durationSeconds).toBeCloseTo(0.05, 9);
    expect(stopTime(hold)).toBeCloseTo(4.475, 9);
  });
});

describe('a camera move without a line', () => {
  it.each(['zoom', 'travel'] as const)('%s: no step rests on it in the middle of the next line', (verb) => {
    const story = compileScript({
      id: 'camera',
      elements: [{ id: 'one', content: { kind: 'text', text: 'One' } }, { id: 'two', content: { kind: 'text', text: 'Two' } }],
      start: { show: ['one', 'two'], line: 'Here are both of them.' },
      scenes: [{ title: 'Scene', steps: [verb === 'zoom' ? { verb, into: 'one' } : { verb, to: 'right', keep: ['one'] }, { verb: 'focus', on: 'one', line: 'Now look at this one here.' }, { verb: 'back', line: 'And then at all.' }] }],
    });
    const words = 'Here are both of them. Now look at this one here. And then at all.'.split(' ').map((text, index) => ({ text, startSeconds: index * 0.5, endSeconds: index * 0.5 + 0.45 }));
    const match = matchVoice(story, { words, durationSeconds: 9 })!;
    const listed = new Set(match.voice.beats.map((beat) => beat.beatId));
    const before = storylineOutline(story);
    const camera = before.stops.find((stop) => !listed.has(stop.beatId))!;
    expect(camera.durationSeconds).toBe(0);

    const outline = storylineOutline(withVoice(story, match.voice));
    expect(outline.stops.map((stop) => stop.beatId)).toEqual(before.stops.filter((stop) => stop !== camera).map((stop) => stop.beatId));
    // Lines end at the words 4, 10 and 14; the next one starts to move 0.2 s before its word.
    expect(outline.stops.map(stopTime)).toEqual([expect.closeTo(2.25, 9), expect.closeTo(5.25, 9), 9]);
  });

  it('counts the last picture of the story, also when the voice does not list it', () => {
    const story = testStory([{ id: 'b1', shot: 'a', text: 'One.' }, { id: 'b2', shot: 'b', seconds: 0 }, { id: 'b3', shot: 'c', seconds: 0 }]);
    expect(storylineOutline(withVoice(story, voiceOf(6, { b1: 0 }))).stops.map((stop) => stop.beatId)).toEqual(['b1', 'b3']);
    expect(storylineOutline(story).stops.map((stop) => stop.beatId)).toEqual(['b1', 'b2', 'b3']);
  });
});

describe('a line that runs on into pictures without words', () => {
  const story = testStory([{ id: 'b1', shot: 'a', text: 'One.' }, { id: 's1', shot: 'b' }, { id: 's2', shot: 'c' }, { id: 'b2', shot: 'd', text: 'Two.' }]);
  const stops = (lastWordEnd: number): string[] => {
    const { beats, durationSeconds } = voiceOf(12, { b1: 0, s1: 3, s2: 5, b2: 7 });
    const word = { index: 0, startSeconds: 1, endSeconds: lastWordEnd };
    return storylineOutline(withVoice(story, { durationSeconds, beats: beats.map((beat) => (beat.beatId === 'b1' ? { ...beat, words: [word] } : beat.beatId === 'b2' ? { ...beat, words: [{ index: 0, startSeconds: 7.2, endSeconds: 8 }] } : beat)) })).stops.map((stop) => stop.beatId);
  };

  it('rests on the line when it ends in time, else on the first picture after its last word', () => {
    expect(stops(3)).toEqual(['b1', 's1', 's2', 'b2']);
    expect(stops(3.1)).toEqual(['s1', 's2', 'b2']);
    expect(stops(5.1)).toEqual(['s2', 'b2']);
    // The last of them is always a stop: the next line is spoken, and starts on its word.
    expect(stops(7.1)).toEqual(['s2', 'b2']);
  });
});

describe('stepping through a story with a voice', () => {
  it('goes forward over every stop once', () => {
    const visited: string[] = [];
    for (let stop = nextStop(voiced, 0); stop; stop = nextStop(voiced, stopTime(stop))) visited.push(stop.beatId);
    expect(visited).toEqual(['b1', 'b2', 'b3']);
  });

  it('goes back from the end and from a stop to the stop before', () => {
    expect(previousStop(voiced, 16)?.beatId).toBe('b2');
    expect(previousStop(voiced, stopTime(voiced.stops[1]))?.beatId).toBe('b1');
    expect(previousStop(voiced, stopTime(voiced.stops[0]))?.beatId).toBe('b1');
  });

  it('goes back from the middle of a line to the stop it left', () => {
    expect(previousStop(voiced, 12)?.beatId).toBe('b2');
    expect(previousStop(voiced, 7)?.beatId).toBe('b1');
  });

  it('stays as it was for a key picture without length in a story without a voice', () => {
    const outline = storylineOutline(testStory([{ id: 'b1', shot: 'a' }, { id: 'b2', shot: 'b', seconds: 0 }, { id: 'b3', shot: 'c' }]));
    expect(previousStop(outline, 3)?.beatId).toBe('b2');
  });
});

describe('a picture that stays for more speech segments', () => {
  const story = withSegments(testStory([{ id: 'b1', shot: 'a', text: 'One.' }, { id: 'stay', shot: 'b', text: 'Two.' }, { id: 'pic', shot: 'c' }, { id: 'b2', shot: 'd', text: 'Three.' }]), 'stay', ['And more.', 'And more still.']);
  const said = (startSeconds: number, endSeconds: number) => ({ startSeconds, words: [{ index: 0, startSeconds, endSeconds }] });
  /** The picture without words takes its time from 9 s on. */
  const outlineOf = (stay: Partial<VoiceBeat>, b1End = 2) =>
    storylineOutline(
      withVoice(story, { durationSeconds: 14, beats: [{ beatId: 'b1', ...said(0, b1End) }, { beatId: 'stay', startSeconds: 3, ...stay }, { beatId: 'pic', startSeconds: 9 }, { beatId: 'b2', ...said(11, 12) }] }),
    );
  const stopIds = (outline: StorylineOutline): string[] => outline.stops.map((stop) => stop.beatId);

  it('is one stop, resting 0.05 s before the next move, after its last segment', () => {
    const outline = outlineOf({ ...said(3, 4), more: [said(5, 6), said(7, 8.5)] });
    expect(stopIds(outline)).toEqual(['b1', 'stay', 'pic', 'b2']);
    expect(outline.stops[1].enterSeconds).toBe(3);
    expect(stopTime(outline.stops[1])).toBeCloseTo(8.95, 9);
  });

  it('is no stop when its last segment runs on into a picture without words', () => {
    expect(stopIds(outlineOf({ ...said(3, 4), more: [said(5, 6), said(7, 9.5)] }))).toEqual(['b1', 'pic', 'b2']);
  });

  it('does not count as silent when only its first segment was not heard', () => {
    // The line before runs on into the picture, which would make a silent picture the stop.
    const more = [said(5, 6), said(7, 8)];
    expect(stopIds(outlineOf({ more }, 3.1))).toEqual(['b1', 'stay', 'pic', 'b2']);
    expect(stopIds(outlineOf({ more: more.map(({ startSeconds }) => ({ startSeconds })) }, 3.1))).toEqual(['stay', 'pic', 'b2']);
  });
});
