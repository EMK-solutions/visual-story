import { describe, expect, it } from 'vitest';
import { alignWords } from '../voice/align';
import { captionAt } from '../voice/captions';
import { matchVoice } from '../voice/match';
import { numberValue } from '../voice/number-value';
import type { SpokenWord } from '../voice/transcript';
import { testStory } from './voice-helpers';

const LEAD = 0.2;

/** Words of 0.4 s with 0.1 s between them, from `start` on. */
function say(text: string, start = 0): SpokenWord[] {
  return text.split(' ').map((word, index) => ({ text: word, startSeconds: start + index / 2, endSeconds: start + index / 2 + 0.4 }));
}

describe('numberValue', () => {
  it.each([
    ['2026', 2026],
    ['twenty twenty six', 2026],
    ['two thousand twenty six', 2026],
    ['nineteen ninety nine', 1999],
    ['five million', 5_000_000],
    ['5 million', 5_000_000],
    ['two point four million', 2_400_000],
    ['2.4 million', 2_400_000],
    ['two hundred twenty six', 226],
    ['three hundred thousand', 300_000],
    ['one million two hundred', 1_000_200],
    ['zero', 0],
    ['', null],
    ['words', null],
  ])('reads "%s" as %s', (key, value) => {
    expect(numberValue(key)).toBe(value);
  });
});

describe('a number at the end of a line and one at the start of the next', () => {
  const PAIRS = [
    { lines: ['We changed the plan in 2026.', 'Three things were new.'], spoken: ['We changed the plan in 2026', 'Three things were new'] },
    { lines: ['We changed the plan in 2026.', 'Three things were new.'], spoken: ['We changed the plan in twenty twenty-six', 'three things were new'] },
    { lines: ['Sales grew to five million.', 'One market led the way.'], spoken: ['Sales grew to five million', 'One market led the way'] },
  ];
  const CASES = PAIRS.flatMap((pair) =>
    [0, 1.5].flatMap((pause) => [true, false].map((hasMarks) => ({ ...pair, pause, hasMarks, name: `${pair.spoken.join(' / ')}, ${pause} s pause, ${hasMarks ? 'with' : 'without'} full stops` }))),
  );

  it.each(CASES)('$name', ({ lines, spoken, pause, hasMarks }) => {
    const [one, two] = spoken.map((text) => (hasMarks ? `${text}.` : text));
    const first = say(one);
    const second = say(two, first.length / 2 + pause);
    const story = testStory([{ id: 'b1', shot: 'a', text: lines[0] }, { id: 'b2', shot: 'b', text: lines[1] }]);
    const match = matchVoice(story, { words: [...first, ...second], durationSeconds: second.at(-1)!.endSeconds + 1 })!;

    expect(match.lines.map((line) => line.status)).toEqual(['found', 'found']);
    expect(match.voice.beats[1].startSeconds).toBeCloseTo(second[0].startSeconds - LEAD, 9);
    const project = { ...story, voice: match.voice };
    const lastWord = first.at(-1)!;
    expect(captionAt(project, lastWord.startSeconds + 0.2)).toMatchObject({ beatId: 'b1', current: lines[0].split(' ').length - 1 });
    expect(captionAt(project, second[0].startSeconds + 0.2)).toMatchObject({ beatId: 'b2', current: 0 });
  });
});

describe('one spoken number', () => {
  it.each([
    ['We sold 2.4 million phones', 'we sold two point four million phones'],
    ['We sold 2,400 phones', 'we sold two thousand four hundred phones'],
    ['We sold 2,400 phones', 'we sold 2,400 phones'],
    ['We start in 2026 again', 'we start in twenty twenty-six again'],
  ])('stays one, also when it is read slowly: %s', (line, text) => {
    const words = text.split(' ').map((word, index) => ({ text: word, startSeconds: index * 0.7, endSeconds: index * 0.7 + 0.4 }));
    const alignment = alignWords([line], words);
    expect(alignment.lines[0].status).toBe('found');
    expect(alignment.lineOfWord).toEqual(words.map(() => 0));
  });

  it('is two after a longer silence', () => {
    const words = [...say('we grew to twenty'), ...say('six markets followed', 2.5)];
    expect(alignWords(['We grew to twenty', 'Six markets followed'], words).lineOfWord).toEqual([0, 0, 0, 0, 1, 1, 1]);
  });

  it('is not cut where it is the number of the story', () => {
    const words = [...say('we grew to twenty six markets followed'), ...say('now we have twenty six again', 4)];
    const { lineOfWord, lines } = alignWords(['We grew to twenty.', 'Six markets followed.', 'Now we have twenty six again.'], words);
    expect(lineOfWord).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
    expect(lines[2].words.map((word) => word.startSeconds)).toEqual([4, 4.5, 5, 5.5, 6, 6.5]);
  });
});
