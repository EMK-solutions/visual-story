import { describe, expect, it } from 'vitest';
import { resolveTimeline } from '../timeline';
import type { Project, Transition } from '../types';
import { validateProject } from '../validate';
import { compileScript, type StoryScript } from '../verbs/script';
import { matchVoice, type VoiceMatch } from '../voice/match';
import type { SpokenWord, Transcript } from '../voice/transcript';
import { testStory, voiceOf, withVoice, type TestBeat } from './voice-helpers';

const RED = 'Red apples grow here';
const BLUE = 'Blue boats sail away';
const GREEN = 'Green birds sing loudly';

/** Says texts one after another: a number is a pause in seconds. Half a second per word, no pauses between words. */
function saying(...parts: (string | number)[]): Transcript {
  const words: SpokenWord[] = [];
  let time = 0;
  for (const part of parts) {
    if (typeof part === 'number') {
      time += part;
      continue;
    }
    for (const text of part.split(' ')) {
      words.push({ text, startSeconds: time, endSeconds: time + 0.5 });
      time += 0.5;
    }
  }
  return { words, durationSeconds: time };
}

const line = (id: string, text: string, more: Partial<TestBeat> = {}): TestBeat => ({ id, shot: `shot-${id}`, text, ...more });
const silent = (id: string, more: Partial<TestBeat> = {}): TestBeat => ({ id, shot: `shot-${id}`, seconds: 1, ...more });

function match(beats: readonly TestBeat[], transcript: Transcript, moves: Record<string, Partial<Transition>> = {}): VoiceMatch {
  const project = testStory(beats, moves);
  const result = matchVoice(project, transcript);
  if (!result) throw new Error('nothing matched');
  expect(validateProject(withVoice(project, result.voice))).toMatchObject({ ok: true });
  return result;
}
const startsOf = ({ voice }: VoiceMatch) => Object.fromEntries(voice.beats.map((beat) => [beat.beatId, Math.round(beat.startSeconds * 1000) / 1000]));

describe('which beats get a start', () => {
  it('lists lines and silent key pictures, not the stills on the way', () => {
    const result = match(
      [silent('first', { isInterim: true }), line('red', RED), silent('step', { isInterim: true }), silent('zero', { seconds: 0 }), silent('pic'), line('blue', BLUE), line('green', GREEN)],
      saying(RED, 10, GREEN),
    );
    expect(Object.keys(startsOf(result))).toEqual(['first', 'red', 'pic', 'blue', 'green']);
  });

  it('lists only the last of the stills at the end of a story', () => {
    const result = match([line('red', RED), silent('one', { isInterim: true }), silent('two', { isInterim: true })], saying(RED, 4));
    expect(startsOf(result)).toEqual({ red: 0, two: 2 });
  });

  it('counts what `place` and `zoom` put in between as part of the next move', () => {
    const script: StoryScript = {
      id: 'steps',
      title: 'Steps',
      elements: ['one', 'two', 'three'].map((id) => ({ id, content: { kind: 'text', text: id } })),
      scenes: [
        {
          title: 'Only',
          steps: [
            { verb: 'place', picture: { body: { layout: 'center', items: ['one'] } }, lines: [RED] },
            { verb: 'place', picture: { body: { layout: 'row', items: ['two', 'three'] } }, reveal: 'together', lines: [BLUE] },
            { verb: 'zoom', into: 'two' },
            { verb: 'place', picture: { body: { layout: 'row', items: ['two', 'three'] } }, lines: [GREEN] },
          ],
        },
      ],
    };
    const project = compileScript(script);
    const { voice } = matchVoice(project, saying(RED, 2, BLUE, 2, GREEN))!;
    const holds = resolveTimeline(project).segments.flatMap((each) => (each.kind === 'hold' ? [each] : []));
    const snapshots = new Map(project.story.snapshots.map((each) => [each.id, each]));
    const texts = new Map(project.speech.segments.map((each) => [each.id, each.text]));
    const expected = holds.filter((hold, index) => index === 0 || texts.get(hold.speechSegmentId) !== '' || (hold.durationSeconds > 0 && snapshots.get(hold.snapshotId)?.kind !== 'interim'));
    expect(holds.length).toBeGreaterThan(expected.length);
    expect(voice.beats.map((beat) => beat.beatId)).toEqual(expected.map((hold) => hold.beatId));
    expect(voice.beats.filter((beat) => beat.words).map((beat) => beat.startSeconds)).toEqual([expect.any(Number), 3.8, 7.8]);
  });
});

describe('lines that were heard', () => {
  it('start 0.2 s before their first word, the first beat at 0', () => {
    expect(startsOf(match([line('red', RED), line('blue', BLUE)], saying(1, RED, 1, BLUE)))).toEqual({ red: 0, blue: 3.8 });
  });

  it('have no lead when nothing was said before them', () => {
    expect(startsOf(match([silent('open'), line('red', RED), line('blue', BLUE)], saying(1, RED, 1, BLUE)))).toEqual({ open: 0, red: 1, blue: 3.8 });
    expect(startsOf(match([line('red', RED), line('blue', BLUE), line('green', GREEN)], saying(1, BLUE, 1, GREEN)))).toEqual({ red: 0, blue: 1, green: 3.8 });
  });

  it('hold through a sentence that is not in the story', () => {
    const result = match([line('red', RED), line('blue', BLUE)], saying(RED, 'purple elephants dance', BLUE));
    expect(startsOf(result)).toEqual({ red: 0, blue: 3.3 });
  });

  it('never start before the one before them, or after the end', () => {
    const quick: Transcript = {
      words: ['Go', 'now', 'Run', 'fast', 'Stop', 'there'].map((text, index) => ({ text, startSeconds: index * 0.05, endSeconds: index * 0.05 + 0.05 })),
      durationSeconds: 0.3,
    };
    const { voice } = match([line('a', 'Go now'), line('b', 'Run fast'), silent('pic'), line('c', 'Stop there')], quick);
    const starts = voice.beats.map((beat) => beat.startSeconds);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(Math.min(...starts)).toBe(0);
    expect(Math.max(...starts)).toBeLessThanOrEqual(0.3);
  });
});

describe('pictures without words', () => {
  const PICTURE = [line('red', RED), silent('pic'), line('blue', BLUE)];

  it('start when the line before them ends, in a long pause and in one that is just long enough', () => {
    expect(startsOf(match(PICTURE, saying(RED, 5, BLUE)))).toEqual({ red: 0, pic: 2, blue: 6.8 });
    // The move of 1 s needs 1.111 s, and the next line starts 0.2 s early.
    expect(startsOf(match(PICTURE, saying(RED, 1.32, BLUE)))).toEqual({ red: 0, pic: 2, blue: 3.12 });
  });

  it('start early without a pause, and leave the lines around them on their words', () => {
    expect(startsOf(match(PICTURE, saying(RED, BLUE)))).toEqual({ red: 0, pic: 0.9, blue: 1.8 });
    const short = match(PICTURE, saying(RED, BLUE), { 'shot-red>shot-pic': { durationSeconds: 0.45 } });
    expect(startsOf(short)).toEqual({ red: 0, pic: 1.3, blue: 1.8 });
  });

  it('never start later because their moves are long', () => {
    const result = match(PICTURE, saying(RED, 10, BLUE), { 'shot-red>shot-pic': { durationSeconds: 11 } });
    expect(startsOf(result).pic).toBe(2);
  });

  it('open and close a story', () => {
    expect(startsOf(match([silent('pic'), line('red', RED)], saying(3, RED)))).toEqual({ pic: 0, red: 3 });
    expect(startsOf(match([line('red', RED), silent('pic')], saying(RED, 2)))).toEqual({ red: 0, pic: 2 });
  });

  it('share a pause in proportion to their natural length', () => {
    const result = match([line('red', RED), silent('one'), silent('two', { seconds: 3 }), line('blue', BLUE)], saying(RED, 6.2, BLUE));
    expect(startsOf(result)).toEqual({ red: 0, one: 2, two: 4, blue: 8 });
  });
});

describe('lines that were not heard', () => {
  const ALL = [line('red', RED), line('blue', BLUE), line('green', GREEN)];

  it('get a time between their neighbours and are reported', () => {
    const result = match(ALL, saying(RED, 3, GREEN));
    expect(startsOf(result)).toEqual({ red: 0, blue: 2, green: 4.8 });
    expect(result.lines.map(({ number, status }) => [number, status])).toEqual([[1, 'found'], [2, 'missing'], [3, 'found']]);
    expect(result.voice.beats[1]).not.toHaveProperty('words');
  });

  it('may be the first or the last', () => {
    expect(startsOf(match(ALL, saying(3, BLUE, GREEN)))).toEqual({ red: 0, blue: 3, green: 4.8 });
    expect(startsOf(match(ALL, saying(RED, BLUE, 2)))).toEqual({ red: 0, blue: 1.8, green: 4 });
  });

  it('share the gap with a silent picture beside them', () => {
    const result = match([ALL[0], silent('pic'), line('blue', BLUE, { seconds: 3 }), ALL[2]], saying(RED, 6.2, GREEN));
    expect(startsOf(result)).toEqual({ red: 0, pic: 2, blue: 4, green: 8 });
  });

  it('start with other words spoken in their place', () => {
    expect(startsOf(match(ALL, saying(RED, 2, 'purple elephants dance under bridges', 2, GREEN)))).toEqual({ red: 0, blue: 3.8, green: 8.3 });
    expect(startsOf(match(ALL, saying(RED, 0.1, 'purple elephants dance under bridges', 2, GREEN))).blue).toBe(2);
  });

  it('leave a silent picture where it is when words outside the story follow', () => {
    const result = match([ALL[0], silent('pic'), ALL[2]], saying(RED, 2, 'purple elephants dance', 2, GREEN));
    expect(startsOf(result).pic).toBe(2);
  });
});

describe('the report and the words', () => {
  it('counts spoken lines only', () => {
    const { lines } = match([silent('open'), line('red', RED), silent('pic'), line('blue', BLUE)], saying(1, RED, 3, BLUE));
    expect(lines).toEqual([
      { beatId: 'red', number: 1, text: RED, status: 'found' },
      { beatId: 'blue', number: 2, text: BLUE, status: 'found' },
    ]);
  });

  it('closes short gaps between the words of a line, unless something else was said', () => {
    const word = (text: string, startSeconds: number, endSeconds: number): SpokenWord => ({ text, startSeconds, endSeconds });
    const transcript: Transcript = {
      words: [word('Red', 0, 0.3), word('apples', 0.5, 1), word('grow', 1.4, 1.6), word('um', 1.65, 1.75), word('here', 1.8, 2), word('Blue', 2.1, 2.5), word('boats', 2.8, 3)],
      durationSeconds: 4,
    };
    const { voice } = match([line('red', RED), line('blue', 'Blue boats')], transcript);
    expect(voice.beats[0].words?.map((each) => each.endSeconds)).toEqual([0.5, 1, 1.6, 2]);
    expect(voice.beats[1].words?.map((each) => each.endSeconds)).toEqual([2.8, 3]);
  });
});

describe('matchVoice', () => {
  const STORY: Project = testStory([line('red', RED), line('blue', BLUE)]);

  it('gives null when no line was found', () => {
    expect(matchVoice(STORY, saying('purple elephants dance under bridges'))).toBeNull();
    expect(matchVoice(STORY, { words: [], durationSeconds: 3 })).toBeNull();
    expect(matchVoice(testStory([silent('one'), silent('two')]), saying(RED))).toBeNull();
  });

  it('leaves the project as it was, and does not look at the voice it has', () => {
    const copy = JSON.parse(JSON.stringify(STORY)) as Project;
    const result = matchVoice(STORY, saying(RED, 1, BLUE));
    expect(STORY).toEqual(copy);
    expect(matchVoice(withVoice(STORY, voiceOf(50, { red: 0, blue: 40 })), saying(RED, 1, BLUE))).toEqual(result);
  });
});
