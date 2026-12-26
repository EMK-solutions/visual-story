import { describe, expect, it } from 'vitest';
import { compareWords, splitSegments, storyLines, withRecordedWords, wordDifferences, type SpokenWord } from '../index';
import { voiceTranscript } from '../fixtures/data-sets/voice';
import { demo } from './acceptance/demo-scripts';
import { spokenLine } from './voice-helpers';

const say = (text: string): SpokenWord[] => spokenLine(text, 0, 0.5);
/** Words with a pause of one second between them. */
const sayApart = (...words: string[]): SpokenWord[] => words.flatMap((word, index) => spokenLine(word, index * 1.5, 0.5));
const same = (script: string, said = script.trim()) => ({ isSame: true, script, said });
const other = (script: string, said: string) => ({ isSame: false, script, said });
const countAfter = (speech: string, said: SpokenWord[]): number => wordDifferences(splitSegments(withRecordedWords(speech, said)).map(({ text }) => text), said);

const LINE = 'Yellow taxis wait outside.';

describe('compareWords and withRecordedWords', () => {
  it('keep a script that was said as it stands, letter for letter', () => {
    const speech = '  Yellow taxis — wait\n\noutside. ';
    expect(compareWords(speech, say('yellow taxis wait outside'))).toEqual([same(speech, 'yellow taxis wait outside')]);
    expect(withRecordedWords(speech, say('yellow taxis wait outside'))).toBe(speech);
  });

  it.each([
    ['replaced', 'Yellow taxis stand outside.', [same('Yellow taxis'), other(' wait', 'stand'), same(' outside.')], 'Yellow taxis stand outside.'],
    ['left out at the start', 'taxis wait outside.', [other('Yellow', ''), same(' taxis wait outside.')], 'taxis wait outside.'],
    ['left out in the middle', 'Yellow taxis outside.', [same('Yellow taxis'), other(' wait', ''), same(' outside.')], 'Yellow taxis outside.'],
    ['left out at the end', 'Yellow taxis wait', [same('Yellow taxis wait'), other(' outside.', '')], 'Yellow taxis wait'],
    ['added at the start', 'so Yellow taxis wait outside.', [other('', 'so'), same(LINE)], 'So Yellow taxis wait outside.'],
    ['added in the middle', 'Yellow taxis always wait outside.', [same('Yellow taxis'), other('', 'always'), same(' wait outside.')], 'Yellow taxis always wait outside.'],
    ['added at the end', 'Yellow taxis wait outside. today', [same(LINE), other('', 'today')], 'Yellow taxis wait outside. today.'],
  ])('show a word that was %s', (_, said, pieces, text) => {
    expect(compareWords(LINE, say(said))).toEqual(pieces);
    expect(withRecordedWords(LINE, say(said))).toBe(text);
    expect(countAfter(LINE, say(said))).toBe(0);
  });
});

describe('withRecordedWords and line breaks', () => {
  const LINES = 'Red apples grow.\nGreen pears fall.\nBlue plums wait.';

  it('starts a line anew when its first word was left out', () => {
    expect(withRecordedWords(LINES, say('Red apples grow. pears fall. Blue plums wait.'))).toBe('Red apples grow.\npears fall.\nBlue plums wait.');
  });

  it('leaves one line break when a whole line was left out', () => {
    expect(withRecordedWords(LINES, say('Red apples grow. Blue plums wait.'))).toBe('Red apples grow.\nBlue plums wait.');
  });

  it.each(['Red apples.\n\nGreen pears.\nBlue plums.', 'Red apples.\nGreen pears.\n\nBlue plums.'])('keeps an empty line between paragraphs: %j', (speech) => {
    expect(withRecordedWords(speech, say('Red apples. Blue plums.'))).toBe('Red apples.\n\nBlue plums.');
  });

  it.each([
    ['between lines', 'Red apples.\n> note\nGreen pears.\nBlue plums.', 'Red apples. Blue plums.', 'Red apples.\n> note\nBlue plums.'],
    ['at the start', '> note\nRed apples.', 'so Red apples.', '> note\nSo Red apples.'],
    ['at the end', 'Red apples.\n> note', 'Red', 'Red\n> note'],
    ['two of them', 'Red.\n> one\nGreen.\n> two\nBlue.', 'Red. Blue.', 'Red.\n> one\n> two\nBlue.'],
    ['alone', '> note', 'Red apples', '> note\nRed apples'],
  ])('keeps lines that are not spoken: %s', (_, speech, said, text) => {
    expect(withRecordedWords(speech, say(said))).toBe(text);
    expect(compareWords(speech, say(said)).map(({ script }) => script).join('')).toBe(speech);
    expect(countAfter(speech, say(said))).toBe(0);
  });

  it('never makes a line of the script silent', () => {
    expect(withRecordedWords('Item # five stays.', say('five stays.'))).toBe('five stays.');
  });
});

describe('words written in another way', () => {
  it.each([
    ["We don't stop.", 'we do not stop'],
    ['We do not stop.', "we don't stop"],
    ['It is 26 now.', 'it is twenty six now'],
    ['It is twenty six now.', 'it is 26 now'],
  ])('are the same: %s', (speech, said) => {
    expect(compareWords(speech, say(said))).toEqual([same(speech, said)]);
    expect(withRecordedWords(speech, say(said))).toBe(speech);
  });

  it('are one changed word when only a part of it was said', () => {
    expect(compareWords("We don't stop.", say('We do stop.'))).toEqual([same('We'), other(" don't", 'do'), same(' stop.')]);
    expect(withRecordedWords("We don't stop.", say('We do stop.'))).toBe('We do stop.');
  });

  it('leave sounds of thinking out', () => {
    const said = say('Yellow um taxis uh stand outside.');
    expect(compareWords(LINE, said)).toEqual([same('Yellow taxis'), other(' wait', 'stand'), same(' outside.')]);
    expect(withRecordedWords(LINE, said)).toBe('Yellow taxis stand outside.');
  });
});

describe('marks, capitals and numbers', () => {
  it.each([
    ['gets the point', 'Yellow taxis wait here', 'Yellow taxis wait here.'],
    ['keeps its own mark', 'Yellow taxis wait here!', 'Yellow taxis wait here!'],
    ['gets the capital', 'green taxis wait outside', 'Green taxis wait outside.'],
  ])('a new word %s', (_, said, text) => {
    expect(withRecordedWords(LINE, say(said))).toBe(text);
  });

  it('keeps two numbers apart that were said with a pause', () => {
    const said = sayApart('three', 'two');
    expect(withRecordedWords('5', said)).toBe('three, two');
    expect(countAfter('5', said)).toBe(0);
  });

  it('keeps two numbers of the author apart when the words between them were left out', () => {
    const said = sayApart('five', 'six');
    expect(withRecordedWords('5 apples 6', said)).toBe('5, 6');
    expect(countAfter('5 apples 6', said)).toBe(0);
  });
});

describe('an empty side', () => {
  it('without a script has all words', () => {
    expect(compareWords('', say('Yellow taxis'))).toEqual([other('', 'Yellow taxis')]);
    expect(withRecordedWords('', say('Yellow taxis'))).toBe('Yellow taxis');
  });

  it('without words leaves only the lines that are not spoken', () => {
    expect(compareWords(LINE, [])).toEqual([other(LINE, '')]);
    expect(withRecordedWords(LINE, [])).toBe('');
    expect(withRecordedWords('Red.\n> note\nBlue.', [])).toBe('> note');
  });

  it('on both sides has no pieces', () => {
    expect(compareWords('', [])).toEqual([]);
    expect(withRecordedWords('', [])).toBe('');
  });
});

describe('the readings of the demo story', () => {
  const story = demo('uc-voice-001');
  const lines = storyLines(story);
  const scenes = story.story.sceneIds.map((sceneId) => {
    const beats = new Set(story.story.scenes[sceneId].beats.map(({ id }) => id));
    return lines.filter(({ beatId }) => beats.has(beatId)).map(({ text }) => text).join('\n');
  });
  const wordCount = (text: string): number => text.split(/\s+/).filter((word) => word !== '').length;

  it.each([
    { setId: 'voice-clean-read', cuts: [0, 10.51, 32.35, 42.62, Infinity], expected: [0, 0, 0, 0] },
    { setId: 'voice-pauses', cuts: [0, 14.78, 47.28, 60.35, Infinity], expected: [0, 1, 0, 0] },
  ])('show in $setId the differences that are counted', ({ setId, cuts, expected }) => {
    const { words } = voiceTranscript(setId);
    scenes.forEach((speech, index) => {
      const said = words.filter(({ startSeconds }) => startSeconds >= cuts[index] && startSeconds < cuts[index + 1]);
      const pieces = compareWords(speech, said);
      expect(pieces.map(({ script }) => script).join('')).toBe(speech);
      const changed = pieces.filter(({ isSame }) => !isSame).reduce((sum, piece) => sum + Math.max(wordCount(piece.script), wordCount(piece.said)), 0);
      expect(changed).toBe(expected[index]);
      expect(countAfter(speech, said)).toBe(0);
    });
  });
});

it('compares 2,000 words within 2 s', () => {
  // 600 words that are repeated, as in a real text, and every tenth one was said in another way.
  const syllables = 'ba ke li mo nu ra se ti vo zu'.split(' ');
  const wordOf = (n: number): string => [n, Math.floor(n / 10) + 3, Math.floor(n / 100) + n * 3].map((part) => syllables[part % 10]).join('');
  const words = Array.from({ length: 2000 }, (_, index) => wordOf((index * 37) % 600));
  const said = words.map((word, index) => (index % 10 === 0 ? 'and' : word));
  const start = Date.now();
  const pieces = compareWords(words.join(' '), say(said.join(' ')));
  expect(Date.now() - start).toBeLessThan(2000);
  expect(pieces.filter(({ isSame }) => !isSame)).toHaveLength(200);
});
