import { describe, expect, it } from 'vitest';
import { nextStop, previousStop, stopTime, storylineOutline, type StorylineOutline } from '../outline';
import { testStory, voiceOf, withVoice } from './voice-helpers';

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
