import { describe, expect, it } from 'vitest';
import { getDataSet } from '../fixtures/data-sets';
import { VOICE_SETS, voiceTranscript } from '../fixtures/data-sets/voice';
import { MISSING_SHARE, WEAK_SHARE, alignWords, type Alignment } from '../voice/align';
import type { SpokenWord } from '../voice/transcript';

// The spoken texts of P0-use-cases.md, word for word.
const LOCAL_AI_LINES = [
  'Can local AI power your photo and video library?',
  'Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private?',
  'Find a photo or video by describing it in plain language.',
  'Detect faces automatically, and recognize family and friends in both photos and videos.',
  'Find similar images.',
  'Analyze images and extract the data, for example from an invoice.',
  'Transcribe speech to text, and then search it.',
  'And even more.',
  "That's the challenge I took on a few months ago, as a proof of concept.",
  "It wasn't as easy as I thought,",
  'but it worked!',
  "Let's start with face detection and recognition.",
];
const PAYMENTS_LINES = [
  'Payments come first this quarter.',
  'The work covers checkout, refunds and fraud, and a few smaller topics.',
  'Checkout gets the most time, because every customer sees it.',
];
const ADDED = 'And then I thought it worked but it was not as easy as that.';

interface Said extends SpokenWord {
  /** Position of the line the word belongs to; null when it is not in the story. */
  line: number | null;
}

function saidIn(id: string): Said[] {
  const rows = getDataSet(id)!.rows;
  return voiceTranscript(id).words.map((word, index) => ({ ...word, line: rows[index].line === null ? null : Number(rows[index].line) - 1 }));
}

/** Half a second per word, without pauses. */
function say(text: string, line: number | null = null): Said[] {
  return text.split(' ').map((word, index) => ({ text: word, startSeconds: index / 2, endSeconds: index / 2 + 0.4, line }));
}

const statusesOf = (alignment: Alignment) => alignment.lines.map((line) => line.status);
const linesOf = (words: readonly Said[]) => words.map((word) => word.line);

function expectRising(alignment: Alignment): void {
  for (const { words } of alignment.lines) {
    words.forEach((word, index) => {
      expect(word.endSeconds).toBeGreaterThanOrEqual(word.startSeconds);
      if (index === 0) return;
      expect(word.index).toBeGreaterThan(words[index - 1].index);
      expect(word.startSeconds).toBeGreaterThanOrEqual(words[index - 1].endSeconds);
    });
  }
}

describe('the voice data sets', () => {
  it.each([
    ['voice-clean-read', LOCAL_AI_LINES],
    ['voice-pauses', LOCAL_AI_LINES],
    ['voice-quick-list', PAYMENTS_LINES],
  ])('%s: every word goes to its line', (id, lines) => {
    const said = saidIn(id);
    const alignment = alignWords(lines, said);
    expect(alignment.lineOfWord).toEqual(linesOf(said));
    expect(new Set(statusesOf(alignment))).toEqual(new Set(['found']));
    expect(alignment.lines.map((line) => line.words.length)).toEqual(lines.map((line) => line.split(' ').length));
    expectRising(alignment);
  });

  it.each(VOICE_SETS)('%s: "Analyse" is the story word "Analyze"', (id) => {
    const said = saidIn(id);
    const heard = said.find((word) => word.text === 'Analyse')!;
    expect(alignWords(LOCAL_AI_LINES, said).lines[5].words[0]).toEqual({ index: 0, startSeconds: heard.startSeconds, endSeconds: heard.endSeconds });
  });

  it('matches the second "then", and neither the first nor "um"', () => {
    const said = saidIn('voice-pauses');
    const { lineOfWord, lines } = alignWords(LOCAL_AI_LINES, said);
    const thens = said.flatMap((word, index) => (word.text.startsWith('then') ? [index] : []));
    expect(thens.map((index) => lineOfWord[index])).toEqual([null, 6]);
    expect(lines[6].words.find((word) => word.index === 5)?.startSeconds).toBe(said[thens[1]].startSeconds);
    expect(lineOfWord[said.findIndex((word) => word.text === 'um,')]).toBeNull();
  });
});

describe('skipped lines and added sentences', () => {
  const clean = saidIn('voice-clean-read');
  const without = (...skipped: number[]) => clean.filter((word) => !skipped.includes(word.line!));
  const expectMissing = (skipped: number[]): void => {
    const said = without(...skipped);
    const alignment = alignWords(LOCAL_AI_LINES, said);
    expect(statusesOf(alignment)).toEqual(LOCAL_AI_LINES.map((_, line) => (skipped.includes(line) ? 'missing' : 'found')));
    expect(alignment.lineOfWord).toEqual(linesOf(said));
    for (const line of skipped) expect(alignment.lines[line].words).toEqual([]);
  };

  it.each(LOCAL_AI_LINES.map((text, line) => [line + 1, text] as const))('reports line %i as missing when it is not said: %s', (number) => {
    expectMissing([number - 1]);
  });

  it('reports two missing lines in a row', () => {
    expectMissing([3, 4]);
  });

  it.each([
    ['before line 1', 0],
    ['between lines 5 and 6', clean.findIndex((word) => word.line === 5)],
    ['after line 12', clean.length],
  ])('leaves an added sentence out %s', (_, at) => {
    const said = [...clean.slice(0, at), ...say(ADDED), ...clean.slice(at)];
    const alignment = alignWords(LOCAL_AI_LINES, said);
    expect(alignment.lineOfWord).toEqual(linesOf(said));
    expect(new Set(statusesOf(alignment))).toEqual(new Set(['found']));
  });

  it('keeps the last word of a line when an added sentence ends with the same word', () => {
    const at = clean.findIndex((word) => word.line === 2);
    const added = say('You can find a photo of your family in the library and it is private.');
    const said = [...clean.slice(0, at), ...added, ...clean.slice(at)];
    expect(alignWords(LOCAL_AI_LINES, said).lineOfWord).toEqual(linesOf(said));
  });

  it('counts the second one when a whole line is said twice', () => {
    const line5 = clean.filter((word) => word.line === 4);
    const at = clean.indexOf(line5[0]);
    const said = [...clean.slice(0, at), ...line5.map((word) => ({ ...word, line: null })), ...clean.slice(at)];
    expect(alignWords(LOCAL_AI_LINES, said).lineOfWord).toEqual(linesOf(said));
  });
});

describe('lines with similar words', () => {
  const LINES = ['Our team in Berlin grew this year', 'Our team in Munich grew this year'];

  it.each([
    ['Our team in um Munich grew this year', 1],
    ['Our team in Munich um grew this year', 1],
    ['Our team in Berlin um grew this year', 0],
    ['Our team in um Berlin grew this year', 0],
  ])('%s: an added word does not divide it between two lines', (text, line) => {
    const { lineOfWord } = alignWords(LINES, say(text));
    expect(lineOfWord).toEqual(text.split(' ').map((word) => (word === 'um' ? null : line)));
  });

  it('keeps the last word of a line after an added word when the next line starts with the same one', () => {
    const { lineOfWord } = alignWords(['Sales with this year', 'Year Munich growth in Spain'], say('Sales with this um year um Munich growth in Spain'));
    expect(lineOfWord).toEqual([0, 0, 0, null, 0, null, 1, 1, 1, 1]);
  });
});

describe('the same thing said differently', () => {
  it('matches numbers, signs and contractions', () => {
    const said = say('we grew twenty percent to two point four million dollars in twenty twenty-six');
    const alignment = alignWords(['We grew 20% to $2.4 million in 2026.'], said);
    expect(statusesOf(alignment)).toEqual(['found']);
    expect(alignment.lineOfWord).toEqual(said.map(() => 0));
    const spans = new Map(alignment.lines[0].words.map((word) => [word.index, [word.startSeconds, word.endSeconds]]));
    expect(spans.get(2)).toEqual([1, 1.9]); // 20%: "twenty percent"
    expect(spans.get(4)).toEqual([2.5, 4.9]); // $2.4: "two point four million dollars"
    expect(spans.get(7)).toEqual([5.5, 6.4]); // 2026: "twenty twenty-six"
    expectRising(alignment);
  });

  it.each([
    ['In 2026, three teams shipped it.', 'in 2026 three teams shipped it'],
    ['Are you ready? Three, two, one.', 'are you ready three two one'],
    ['One, two, three and you are done.', 'one two three and you are done'],
  ])('gives each number of "%s" its own time, with no comma heard', (line, heard) => {
    const said = say(heard);
    const { status, words } = alignWords([line], said).lines[0];
    expect(status).toBe('found');
    expect(words.map((word) => word.startSeconds)).toEqual(said.map((word) => word.startSeconds));
  });

  it.each([
    [['We changed it in 2026.', 'One, two, three and done.'], ['we changed it in 2026', 'one two three and done']],
    [['We began in 2005.', 'Three people joined.'], ['we began in two thousand and five', 'three people joined']],
    [['We changed it in 2026.', 'Three people joined.'], ['we changed it in 2025', 'three people joined']],
  ])('starts the second line of %j on its own number, in one breath', (lines, heard) => {
    const firstOfSecond = heard[0].split(' ').length;
    const alignment = alignWords(lines, say(heard.join(' ')));
    expect(statusesOf(alignment)).toEqual(['found', 'found']);
    expect(alignment.lines[1].words[0].startSeconds).toBe(say(heard.join(' '))[firstOfSecond].startSeconds);
  });

  it('gives each word of a spelled number its part of the spoken one', () => {
    const { words } = alignWords(['We sold 2.4 million phones'], say('we sold two point four million phones')).lines[0];
    expect(words[2]).toEqual({ index: 2, startSeconds: 1, endSeconds: 1.9 });
    expect(words[3]).toEqual({ index: 3, startSeconds: 2, endSeconds: 2.9 });
    const digits = alignWords(['We sold twenty six phones'], say('we sold 26 phones')).lines[0].words;
    expect(digits.map((word) => word.startSeconds)).toEqual([0, 0.5, 1, 1.2, 1.5]);
  });

  it('splits the time of "It\'s" evenly between "It" and "is"', () => {
    const { words, status } = alignWords(['It is not easy'], say("It's not easy")).lines[0];
    expect(status).toBe('found');
    expect(words).toEqual([
      { index: 0, startSeconds: 0, endSeconds: 0.2 },
      { index: 1, startSeconds: 0.2, endSeconds: 0.4 },
      { index: 2, startSeconds: 0.5, endSeconds: 0.9 },
      { index: 3, startSeconds: 1, endSeconds: 1.4 },
    ]);
  });
});

describe('misheard words', () => {
  const LINE = ['Detect faces automatically'];

  it('starts a line at its first word, also when that was misheard', () => {
    const clean = saidIn('voice-clean-read');
    const said = clean.map((word) => (word.text === 'Detect' ? { ...word, text: 'Protect' } : word));
    const alignment = alignWords(LOCAL_AI_LINES, said);
    expect(alignment.lineOfWord).toEqual(linesOf(said));
    expect(alignment.lines[3].words[0]).toMatchObject({ index: 0, startSeconds: clean.find((word) => word.line === 3)!.startSeconds });
  });

  it('ignores "um" when it pairs them', () => {
    const { lineOfWord } = alignWords(LINE, say('um Protect faces automatically'));
    expect(lineOfWord).toEqual([null, 0, 0, 0]);
  });

  it('does not pair when the counts differ', () => {
    const { lineOfWord } = alignWords(LINE, say('well Protect faces automatically'));
    expect(lineOfWord).toEqual([null, null, 0, 0]);
  });

  it('is weak with half of the words and missing with one of five', () => {
    expect(statusesOf(alignWords(['Find similar images today'], say('Find similar purple elephants')))).toEqual(['weak']);
    const missing = alignWords(['Detect many faces very quickly'], say('Detect purple elephants under bridges'));
    expect(missing.lines).toEqual([{ status: 'missing', words: [] }]);
    expect(missing.lineOfWord).toEqual([null, null, null, null, null]);
  });

  it('counts a line at exactly the limits as the better one', () => {
    expect([MISSING_SHARE, WEAK_SHARE]).toEqual([1 / 3, 2 / 3]);
    expect(statusesOf(alignWords(['Detect many faces'], say('Detect purple elephants')))).toEqual(['weak']);
    expect(statusesOf(alignWords(['Detect many faces'], say('Detect many elephants')))).toEqual(['found']);
  });
});

describe('edge cases', () => {
  it('works without words, without lines and with empty lines', () => {
    expect(alignWords([], [])).toEqual({ lines: [], lineOfWord: [] });
    expect(alignWords(['Find images', ''], [])).toEqual({
      lines: [{ status: 'missing', words: [] }, { status: 'found', words: [] }],
      lineOfWord: [],
    });
    expect(alignWords([], say('Find images'))).toEqual({ lines: [], lineOfWord: [null, null] });
    expect(alignWords(['', '—'], say('Find images'))).toEqual({
      lines: [{ status: 'found', words: [] }, { status: 'found', words: [] }],
      lineOfWord: [null, null],
    });
  });

  it('reports all lines as missing when nothing fits', () => {
    const alignment = alignWords(LOCAL_AI_LINES, say('purple elephants under bridges'));
    expect(new Set(statusesOf(alignment))).toEqual(new Set(['missing']));
    expect(alignment.lineOfWord).toEqual([null, null, null, null]);
  });

  it('never matches one lone small word', () => {
    expect(alignWords(['Go'], say('go')).lines).toEqual([{ status: 'missing', words: [] }]);
    expect(alignWords(['Find the images'], say('purple the elephants')).lineOfWord).toEqual([null, null, null]);
  });
});

describe('a long script', () => {
  const PLAIN = 'garden window market bridge summer letter doctor kitchen planet silver mountain engine picture harbor teacher village number basket forest candle'.split(' ');
  const NUMBERS = 'one two three four five six seven eight nine ten'.split(' ');
  const LINE_WORDS = 15;

  /** 200 lines; every third word is a number word, so that no two of them stand side by side. */
  const longLines = (): string[] =>
    Array.from({ length: 200 }, (_, line) =>
      Array.from({ length: LINE_WORDS }, (_, index) => {
        const mixed = line * 7 + index * 11 + Math.floor(line / 20) * index;
        return index % 3 === 1 ? NUMBERS[mixed % NUMBERS.length] : PLAIN[mixed % PLAIN.length];
      }).join(' '),
    );

  it('finds each of 3,000 words that repeat 30 different ones, without a long wait', () => {
    const lines = longLines();
    const said = lines.flatMap((text, line) => say(text, line)).map((word, index) => ({ ...word, startSeconds: index / 2, endSeconds: index / 2 + 0.4 }));
    expect(new Set(said.map((word) => word.text)).size).toBe(30);
    const started = Date.now();
    const alignment = alignWords(lines, said);
    const milliseconds = Date.now() - started;
    expect(new Set(statusesOf(alignment))).toEqual(new Set(['found']));
    expect(alignment.lineOfWord).toEqual(linesOf(said));
    expect(alignment.lines.flatMap((line) => line.words.map((word) => word.startSeconds))).toEqual(said.map((word) => word.startSeconds));
    expect(milliseconds).toBeLessThan(1500);
  });
});
