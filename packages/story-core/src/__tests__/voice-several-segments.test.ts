import { describe, expect, it } from 'vitest';
import { resolveTimeline, stateAt } from '../timeline';
import type { HoldSegment, Project, Transition } from '../types';
import { validateProject } from '../validate';
import { matchVoice, type VoiceMatch } from '../voice/match';
import type { SpokenWord } from '../voice/transcript';
import { spokenLine, testStory, withSegments, withVoice, type TestBeat } from './voice-helpers';

const RED = 'Red apples grow here';
const BLUE = 'Blue boats sail away';
const GREEN = 'Green birds sing loudly';
const YELLOW = 'Yellow flowers bloom early';
const PURPLE = 'Purple elephants dance tonight';

const beat = (id: string, text?: string, more: Partial<TestBeat> = {}): TestBeat => ({ id, shot: `shot-${id}`, ...(text ? { text } : { seconds: 1 }), ...more });
/** The picture of `stay` stays while three segments are said. */
const storyOf = (beats: readonly TestBeat[], moves: Record<string, Partial<Transition>> = {}): Project => withSegments(testStory(beats, moves), 'stay', [GREEN, YELLOW], 2);
const STORY = storyOf([beat('red', RED), beat('stay', BLUE), beat('last', PURPLE)]);

/** When each text starts, at half a second per word unless a third value says otherwise. */
type Said = readonly [text: string, startSeconds: number, secondsPerWord?: number];
/** The segments of `STORY`, with pauses between them. */
const ALL: readonly Said[] = [[RED, 1], [BLUE, 4], [GREEN, 6.35], [YELLOW, 9], [PURPLE, 12]];
const without = (...texts: readonly string[]): Said[] => ALL.filter(([text]) => !texts.includes(text));
const DURATION = 15;

function match(project: Project, said: readonly Said[]): VoiceMatch {
  const words: SpokenWord[] = said.flatMap(([text, startSeconds, secondsPerWord = 0.5]) => spokenLine(text, startSeconds, secondsPerWord));
  const result = matchVoice(project, { words, durationSeconds: DURATION });
  if (!result) throw new Error('nothing matched');
  expect(validateProject(withVoice(project, result.voice))).toMatchObject({ ok: true });
  return result;
}

const rounded = (value: number): number => Math.round(value * 1000) / 1000;
/** Per beat the starts of its segments. */
const startsOf = ({ voice }: VoiceMatch) => Object.fromEntries(voice.beats.map(({ beatId, startSeconds, more = [] }) => [beatId, [startSeconds, ...more.map((part) => part.startSeconds)].map(rounded)]));
const segmentsOf = (project: Project, { voice }: VoiceMatch) => resolveTimeline(withVoice(project, voice)).segments;
function holdOf(project: Project, result: VoiceMatch, beatId: string): HoldSegment {
  const hold = segmentsOf(project, result).find((segment): segment is HoldSegment => segment.kind === 'hold' && segment.beatId === beatId);
  if (!hold) throw new Error(`no hold for ${beatId}`);
  return hold;
}

describe('a picture that stays while several segments are said', () => {
  it('starts each further segment exactly on its first word, and the next beat 0.2 s before its own', () => {
    const result = match(STORY, ALL);
    expect(startsOf(result)).toEqual({ red: [0], stay: [3.8, 6.35, 9], last: [11.8] });
    expect(result.voice.beats[1].more?.map(({ startSeconds }) => startSeconds)).toEqual([6.35, 9]);
    expect(result.voice.beats[1].more?.[0].words?.map(({ index }) => index)).toEqual([0, 1, 2, 3]);
    expect(result.voice.beats[0]).not.toHaveProperty('more');
  });

  it('is one hold, from the end of the move to the next beat', () => {
    const hold = holdOf(STORY, match(STORY, ALL), 'stay');
    expect(hold.startSeconds).toBeCloseTo(4.8, 9);
    expect(hold.startSeconds + hold.durationSeconds).toBeCloseTo(11.8, 9);
    expect(hold.moreStartSeconds).toEqual([6.35, 9]);
  });

  it('ends the move within 90% of the first segment, also when that is short and the rest is long', () => {
    const result = match(STORY, [[RED, 1], [BLUE, 4, 0.1], [GREEN, 4.5], [YELLOW, 9], [PURPLE, 12]]);
    const hold = holdOf(STORY, result, 'stay');
    expect(startsOf(result).stay).toEqual([3.8, 4.5, 9]);
    expect(hold.startSeconds).toBeCloseTo(3.8 + 0.9 * 0.7, 9);
    const project = withVoice(STORY, result.voice);
    const rest = stateAt(project, hold.startSeconds).elements;
    for (const time of [4.5, 6, 9, 11.79]) expect(stateAt(project, time).elements).toEqual(rest);
  });

  it('ends a silent camera move and a silent still before the picture there too', () => {
    const story = storyOf([beat('red', RED), beat('step', undefined, { isInterim: true }), beat('stay', BLUE), beat('last', PURPLE)], {
      'shot-red>shot-step': { via: [{ snapshotId: 'x', durationSeconds: 3 }] },
    });
    const result = match(story, ALL);
    expect(startsOf(result)).toEqual({ red: [0], stay: [3.8, 6.35, 9], last: [11.8] });
    // A leg of 3 s, two moves and a still of 1 s each, in 90% of 2.55 s.
    const { startSeconds } = holdOf(story, result, 'stay');
    expect(startSeconds).toBeCloseTo(3.8 + 0.9 * 2.55, 9);
    expect(segmentsOf(story, result).filter((segment) => segment.startSeconds >= 3.8 && segment.startSeconds < startSeconds - 1e-9)).toHaveLength(4);
  });

  it('keeps its picture through words outside the story between two segments', () => {
    const result = match(STORY, [...ALL.slice(0, 3), ['um well okay', 8.4, 0.1], ...ALL.slice(3)]);
    expect(result.voice).toEqual(match(STORY, ALL).voice);
  });

  it('starts at 0 when it opens the story, with the other segments on their words', () => {
    const story = storyOf([beat('stay', BLUE), beat('last', PURPLE)]);
    expect(startsOf(match(story, without(RED)))).toEqual({ stay: [0, 6.35, 9], last: [11.8] });
  });

  it('gives a picture without words after it time from its last segment only', () => {
    const story = storyOf([beat('red', RED), beat('stay', BLUE), beat('pic'), beat('last', PURPLE)]);
    // The last segment is said from 9 to 11 s and the next line follows at once: at most half of 9 to 10.8 s.
    expect(startsOf(match(story, [...ALL.slice(0, 4), [PURPLE, 11]]))).toEqual({ red: [0], stay: [3.8, 6.35, 9], pic: [9.9], last: [10.8] });
  });
});

describe('segments that were not heard', () => {
  /** The starts of all segments in playing order, and of those that were heard. */
  const TEXTS = [RED, BLUE, GREEN, YELLOW, PURPLE];
  const heardStarts = [0, 3.8, 6.35, 9, 11.8];

  it.each([
    ['the first segment', [BLUE]],
    ['a further segment', [GREEN]],
    ['the last segment of the picture', [YELLOW]],
    ['two segments in a row', [BLUE, GREEN]],
    ['two in a row across a change of picture', [YELLOW, PURPLE]],
    ['two in a row into the picture', [RED, BLUE]],
    ['all segments of the picture', [BLUE, GREEN, YELLOW]],
  ])('%s: the others keep their times, and starts never go down', (_, missing) => {
    const result = match(STORY, without(...missing));
    const starts = Object.values(startsOf(result)).flat();
    expect(starts).toHaveLength(5);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    const firstHeard = TEXTS.findIndex((text) => !missing.includes(text));
    TEXTS.forEach((text, index) => {
      if (missing.includes(text)) return;
      // Nothing moves before the speaker starts: the first one that is heard has no lead.
      const expected = index > 0 && index === firstHeard && text !== GREEN && text !== YELLOW ? ALL[index][1] : heardStarts[index];
      expect(starts[index], text).toBeCloseTo(expected, 9);
    });
    // The picture is complete before its first segment that was heard.
    const firstOfStay = [BLUE, GREEN, YELLOW].findIndex((text) => !missing.includes(text));
    if (firstOfStay > 0) expect(holdOf(STORY, result, 'stay').startSeconds).toBeLessThan(starts[1 + firstOfStay]);
    expect(result.lines.filter(({ status }) => status === 'missing').map(({ text }) => text)).toEqual(TEXTS.filter((text) => missing.includes(text)));
  });

  it('the last segment of the story: it gets a place after the last word', () => {
    const story = storyOf([beat('red', RED), beat('stay', BLUE)]);
    const result = match(story, without(YELLOW, PURPLE));
    expect(startsOf(result)).toEqual({ red: [0], stay: [3.8, 6.35, 8.35] });
    expect(result.voice.beats[1].more?.[1]).not.toHaveProperty('words');
  });

  it('the first segment: the picture comes in the gap before the further one', () => {
    const result = match(STORY, without(BLUE));
    expect(startsOf(result).stay).toEqual([3, 6.35, 9]);
    expect(result.voice.beats[1]).not.toHaveProperty('words');
  });
});

describe('the report', () => {
  it('counts every segment, and marks the further ones', () => {
    const { lines } = match(STORY, without(YELLOW));
    expect(lines).toEqual([
      { beatId: 'red', number: 1, text: RED, status: 'found' },
      { beatId: 'stay', number: 2, text: BLUE, status: 'found' },
      { beatId: 'stay', number: 3, text: GREEN, status: 'found', continues: true },
      { beatId: 'stay', number: 4, text: YELLOW, status: 'missing', continues: true },
      { beatId: 'last', number: 5, text: PURPLE, status: 'found' },
    ]);
    expect(lines[1]).not.toHaveProperty('continues');
  });
});
