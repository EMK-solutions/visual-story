import { describe, expect, it } from 'vitest';
import { VOICE_SETS, voiceTranscript } from '../fixtures/data-sets/voice';
import { transcriptSchema } from '../voice/transcript';
import { hasSameWords, isFiller, lineWords, wordUnits } from '../voice/word-units';

const unitsOf = (text: string) => wordUnits(lineWords(text));
const keysOf = (text: string): string[] => unitsOf(text).map((unit) => unit.key);

describe('lineWords', () => {
  it('splits at white space only', () => {
    expect(lineWords("  It's twenty-six —\n photos ")).toEqual(["It's", 'twenty-six', '—', 'photos']);
    expect(lineWords('')).toEqual([]);
    expect(lineWords('  ')).toEqual([]);
  });
});

describe('wordUnits', () => {
  it('makes words comparable and remembers where they stand', () => {
    const units = unitsOf('It’s about 20% or $5 A.I. twenty-six — Photos/Videos');
    const row = (key: string, word: number, part = 0, parts = 1, isNumber = false) => ({ key, isNumber, from: word, to: word, part, parts });
    expect(units).toEqual([
      row('it', 0, 0, 2),
      row('is', 0, 1, 2),
      row('about', 1),
      row('20', 2, 0, 2, true),
      row('percent', 2, 1, 2),
      row('or', 3),
      row('5', 4, 0, 2, true),
      row('dollars', 4, 1, 2),
      row('ai', 5),
      row('twenty six', 6, 0, 1, true),
      row('photos', 8, 0, 2),
      row('videos', 8, 1, 2),
    ]);
  });

  it.each([
    ["can't", 'can not'],
    ['cannot', 'can not'],
    ["won't", 'will not'],
    ['gonna', 'going to'],
    ["wasn't", 'was not'],
    ["we're", 'we are'],
    ["I've", 'i have'],
    ["they'll", 'they will'],
    ["she'd", 'she would'],
    ["I'm", 'i am'],
    ["That's", 'that is'],
    ["wouldn't've", 'would not have'],
    ['R&D', 'r and d'],
    ["'quoted,'", 'quoted'],
    ['Café', 'cafe'],
    ['naïve', 'naive'],
  ])('reads %s as "%s"', (word, expected) => {
    expect(keysOf(word).join(' ')).toBe(expected);
  });

  it.each([
    ['2,400', '2400'],
    ['2.4', '2.4'],
    ['$2,400.50', '2400.50 dollars'],
    ['2026.', '2026'],
  ])('reads the number %s as "%s"', (word, expected) => {
    expect(keysOf(word).join(' ')).toBe(expected);
    expect(unitsOf(word)[0].isNumber).toBe(true);
  });

  it('joins neighbouring numbers into one', () => {
    expect(unitsOf('to two point four million people')).toEqual([
      { key: 'to', isNumber: false, from: 0, to: 0, part: 0, parts: 1 },
      { key: 'two point four million', isNumber: true, from: 1, to: 4, part: 0, parts: 1 },
      { key: 'people', isNumber: false, from: 5, to: 5, part: 0, parts: 1 },
    ]);
    expect(unitsOf('twenty six%')).toEqual([
      { key: 'twenty six', isNumber: true, from: 0, to: 1, part: 0, parts: 1 },
      { key: 'percent', isNumber: false, from: 1, to: 1, part: 1, parts: 2 },
    ]);
  });

  it('keeps "point" a word when it is not between two numbers', () => {
    expect(keysOf('the point is two')).toEqual(['the', 'point', 'is', 'two']);
    expect(keysOf('two point')).toEqual(['two', 'point']);
    expect(unitsOf('point')[0].isNumber).toBe(false);
  });

  it('gives no unit for a lone dash or empty text', () => {
    expect(unitsOf('—')).toEqual([]);
    expect(unitsOf('')).toEqual([]);
  });
});

describe('isFiller', () => {
  it('knows the sounds of thinking', () => {
    expect(['um', 'uh', 'er', 'erm', 'ah', 'hm', 'hmm', 'mm'].every(isFiller)).toBe(true);
    expect(isFiller('then')).toBe(false);
  });
});

describe('hasSameWords', () => {
  it('ignores case, commas, apostrophes and contractions', () => {
    expect(hasSameWords("And then, it's done.", 'and then it’s done')).toBe(true);
    expect(hasSameWords("It's done", 'It is done')).toBe(true);
    expect(hasSameWords('', '—')).toBe(true);
  });

  it('sees a changed, an added and a moved word', () => {
    expect(hasSameWords('Find similar images.', 'Find similar videos.')).toBe(false);
    expect(hasSameWords('Find similar images.', 'Find images.')).toBe(false);
    expect(hasSameWords('Find similar images.', 'Similar find images.')).toBe(false);
  });
});

describe('voiceTranscript', () => {
  it.each([...VOICE_SETS, 'voice-quick-list'])('gives a valid transcript for %s', (id) => {
    expect(transcriptSchema.safeParse(voiceTranscript(id)).success).toBe(true);
  });

  it('lasts one second longer than the last word', () => {
    expect(voiceTranscript('voice-clean-read').durationSeconds).toBeCloseTo(47.49, 6);
    expect(voiceTranscript('voice-pauses').durationSeconds).toBeCloseTo(66.16, 6);
  });

  it('refuses an unknown set and a set without word times', () => {
    expect(() => voiceTranscript('nothing')).toThrow(/Unknown data set/);
    expect(() => voiceTranscript('offices')).toThrow(/word times/);
  });
});
