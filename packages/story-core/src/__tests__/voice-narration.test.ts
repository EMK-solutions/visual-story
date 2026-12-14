import { describe, expect, it } from 'vitest';
import { segmentTimes, splitSegments } from '../index';
import type { Transcript } from '../index';
import { NARRATION_SCRIPTS } from './narration-scripts';

const texts = (script: string): string[] => splitSegments(script).map((segment) => segment.text);

/** The segments of a script, divided by ¦ as the plan writes them. */
const cuts = (...parts: string[]): string[] => parts;

function expectLossless(script: string): void {
  expect(splitSegments(script).map(({ before, text }) => before + text).join('')).toBe(script.trimEnd());
}

describe('splitSegments: the four test scripts', () => {
  it.each(NARRATION_SCRIPTS)('cuts $id into its expected segments', ({ text, segments }) => {
    expect(texts(text)).toEqual(segments);
  });

  it.each(NARRATION_SCRIPTS)('loses nothing of $id', ({ text }) => {
    expectLossless(text);
  });

  it('counts the segments of the plan', () => {
    expect(NARRATION_SCRIPTS.map(({ segments }) => segments.length)).toEqual([11, 12, 11, 14]);
  });
});

const MORE_CASES: readonly (readonly [string, string[]])[] = [
  ['Revenue grew 2.4 percent, e.g. in Basel. Dr. Smith agreed. "Why?" he asked. "It works." Then he left.', cuts('Revenue grew 2.4 percent, e.g. in Basel.', 'Dr. Smith agreed.', '"Why?" he asked.', '"It works."', 'Then he left.')],
  ['We met at 3 p.m. in Bern. It was No. 5 of the list. The answer is no. We stop.', cuts('We met at 3 p.m. in Bern.', 'It was No. 5 of the list.', 'The answer is no.', 'We stop.')],
  ['We left at 3 p.m. We came back.', cuts('We left at 3 p.m.', 'We came back.')],
  ['1. Checkout comes first. 2. Refunds follow.', cuts('1. Checkout comes first.', '2. Refunds follow.')],
  ['It grew in 2026. Three things helped... And then? Yes!', cuts('It grew in 2026.', 'Three things helped...', 'And then?', 'Yes!')],
  ['The U.S. Revenue team and J. Smith left.', cuts('The U.S. Revenue team and J. Smith left.')],
  ['iPhone sales grew. iPads did not.', cuts('iPhone sales grew. iPads did not.')],
  [
    'Every month we look at checkout, refunds, fraud, invoices, reports, support tickets, partner contracts, late deliveries, returns and open questions from the team.',
    cuts('Every month we look at checkout, refunds, fraud, invoices, reports, support tickets, partner contracts, late deliveries, returns and open questions from the team.'),
  ],
  [
    'When a customer opens the app, the map shows the nearest shop, and the list below it shows what is in stock there right now.',
    cuts('When a customer opens the app, the map shows the nearest shop,', 'and the list below it shows what is in stock there right now.'),
  ],
  [
    'The team in Basel packs all parcels by hand because the machine that we bought last year still does not work as it should.',
    cuts('The team in Basel packs all parcels by hand', 'because the machine that we bought last year still does not work as it should.'),
  ],
  [
    'We went to the shop and we looked at every single shelf in the hall and then we wrote down what was there today.',
    cuts('We went to the shop and we looked at every single shelf in the hall', 'and then we wrote down what was there today.'),
  ],
  [
    'The price is 1,200,000 euros, which is more than we planned, so we ask the bank, the owners, and two partners for help this week.',
    cuts('The price is 1,200,000 euros, which is more than we planned,', 'so we ask the bank, the owners, and two partners for help this week.'),
  ],
];

describe('splitSegments: more cases', () => {
  it.each(MORE_CASES)('cuts %s', (script, expected) => {
    expect(texts(script)).toEqual(expected);
    expectLossless(script);
  });

  it('leaves 21 words without a mark or a joining word whole', () => {
    const script = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone';
    expect(texts(script)).toEqual([script]);
  });

  it('leaves 20 words whole, and cuts 21 words that have a place', () => {
    const twenty = 'a b c d e f g h i j k l m n o p q r s t';
    expect(texts(twenty)).toEqual([twenty]);
    expect(texts('a b c d e f g h i j k, l m n o p q r s t u')).toEqual(['a b c d e f g h i j k,', 'l m n o p q r s t u']);
  });

  it('keeps a part at least three words long on both sides', () => {
    const script = 'a, b c d e f g h i j k l m n o p q r s t u v';
    expect(texts(script)).toEqual([script]);
  });

  it('cuts at a lone hyphen, a dash and a semicolon', () => {
    const body = 'one two three four five six seven eight nine ten';
    expect(texts(`${body} - ${body} end`)).toEqual([`${body} -`, `${body} end`]);
    expect(texts(`${body}; ${body} end`)).toEqual([`${body};`, `${body} end`]);
    expect(texts(`${body} — ${body} end`)).toEqual([`${body} —`, `${body} end`]);
  });

  it('cuts at a mark beside a closing quote', () => {
    const body = 'one two three four five six seven eight nine ten';
    expect(texts(`He said "${body}," ${body} end`)).toEqual([`He said "${body},"`, `${body} end`]);
  });

  it('cuts a very long sentence again in its parts', () => {
    const part = 'one two three four five six seven eight nine ten';
    const script = `${part}, ${part}, ${part}, ${part}, ${part}.`;
    expect(texts(script).length).toBeGreaterThanOrEqual(3);
    expect(texts(script).every((segment) => segment.split(' ').length <= 20)).toBe(true);
    expectLossless(script);
  });

  it('takes the earlier of two equally near places', () => {
    const left = 'one two three four five six seven eight nine ten';
    const script = `${left} eleven, twelve ${left} end, ${left}`;
    expect(texts(script)[0]).toBe(`${left} eleven,`);
  });
});

describe('splitSegments: white space', () => {
  it('gives nothing for an empty or blank script', () => {
    expect(splitSegments('')).toEqual([]);
    expect(splitSegments('  \n\t\r\n  ')).toEqual([]);
  });

  it('puts leading white space in `before` of the first segment, and drops the white space at the end', () => {
    expect(splitSegments('\n\n  Hello there.  \n\n')).toEqual([{ before: '\n\n  ', text: 'Hello there.' }]);
  });

  it('keeps double spaces and tabs inside a segment', () => {
    expect(splitSegments('Hello  there\tfriend. Next  one.')).toEqual([
      { before: '', text: 'Hello  there\tfriend.' },
      { before: ' ', text: 'Next  one.' },
    ]);
  });

  it('keeps line breaks as they are in `before`, also \\r\\n', () => {
    const script = 'One.\r\nTwo.\r\n\r\nThree.\rFour.\u2028Five.';
    expect(splitSegments(script).map((segment) => segment.before)).toEqual(['', '\r\n', '\r\n\r\n', '\r', '\u2028']);
    expectLossless(script);
  });

  it('never holds a line break inside a segment', () => {
    const script = 'a b c\nd e f\r\ng h i, j\n\nk';
    expect(splitSegments(script).every(({ text }) => !/[\r\n]/.test(text))).toBe(true);
  });

  it('makes a line of its own a segment, also `---`', () => {
    expect(texts('Before.\n---\nAfter.')).toEqual(['Before.', '---', 'After.']);
  });

  it('puts the spaces after the end of a line before the next segment', () => {
    expect(splitSegments('One.  \n  Two.')).toEqual([
      { before: '', text: 'One.' },
      { before: '  \n  ', text: 'Two.' },
    ]);
  });

  it.each([
    '  leading and trailing  \n',
    'One. Two.\n\n\nThree\tFour. Five',
    'No. 5 is  here.\r\nOk',
    '"Why?" he asked.  "It works."',
    'A B. C',
  ])('loses nothing of %j', (script) => {
    expectLossless(script);
  });
});

// ---- Times -----------------------------------------------------------------

/** Words at the given times; each entry is [text, start, end]. */
function transcript(durationSeconds: number, ...words: [string, number, number][]): Transcript {
  return { words: words.map(([text, startSeconds, endSeconds]) => ({ text, startSeconds, endSeconds })), durationSeconds };
}

const A = 'red apples grow';
const B = 'blue winter skies';
const M1 = 'silent purple elephants';
const M2 = 'seven brave knights fought dragons';

const heardA: [string, number, number][] = [['red', 1, 1.3], ['apples', 1.3, 1.7], ['grow', 1.7, 2]];
const heardB = (at: number): [string, number, number][] => [['blue', at, at + 0.3], ['winter', at + 0.3, at + 0.7], ['skies', at + 0.7, at + 1]];

describe('segmentTimes', () => {
  it('gives every heard segment the start of its first word, and ends it where the next starts', () => {
    const times = segmentTimes([A, B], transcript(6, ...heardA, ...heardB(3)))!;
    expect(times).toEqual([
      { text: A, startSeconds: 1, endSeconds: 3, status: 'found' },
      { text: B, startSeconds: 3, endSeconds: 6, status: 'found' },
    ]);
  });

  it('guesses a segment at the start between the first word and the next start', () => {
    const times = segmentTimes([M1, A, B], transcript(6, ['welcome', 0.5, 0.9], ...heardA, ...heardB(3)))!;
    expect(times.map(({ startSeconds, endSeconds, status }) => [startSeconds, endSeconds, status])).toEqual([
      [0.5, 1, 'missing'],
      [1, 3, 'found'],
      [3, 6, 'found'],
    ]);
  });

  it('guesses a segment in the middle, and two next to each other share the gap by their words', () => {
    const times = segmentTimes([A, M1, M2, B], transcript(8, ...heardA, ...heardB(6)))!;
    // The gap runs from 2 s (end of the last word of the first) to 6 s: 3 and 5 words share it.
    expect(times.map(({ startSeconds, status }) => [startSeconds, status])).toEqual([
      [1, 'found'],
      [2, 'missing'],
      [2 + (4 * 3) / 8, 'missing'],
      [6, 'found'],
    ]);
    expect(times.map(({ endSeconds }) => endSeconds)).toEqual([2, 2 + (4 * 3) / 8, 6, 8]);
  });

  it('guesses a segment at the end up to the end of the sound', () => {
    const times = segmentTimes([A, M1], transcript(5, ...heardA))!;
    expect(times.map(({ startSeconds, endSeconds, status }) => [startSeconds, endSeconds, status])).toEqual([
      [1, 2, 'found'],
      [2, 5, 'missing'],
    ]);
    expect(times.at(-1)!.endSeconds).toBe(5);
  });

  it('gives a segment 0 s when there is no gap, and starts it with the next one', () => {
    const times = segmentTimes([A, M1, B], transcript(5, ...heardA, ...heardB(2)))!;
    expect(times[1]).toEqual({ text: M1, startSeconds: 2, endSeconds: 2, status: 'missing' });
  });

  it('shares the gap with a segment that has no words', () => {
    const times = segmentTimes([A, '---', B], transcript(6, ...heardA, ...heardB(4)))!;
    expect(times[1]).toEqual({ text: '---', startSeconds: 2, endSeconds: 4, status: 'found' });
  });

  it('never goes back in time', () => {
    const times = segmentTimes([M1, A, M2, B, M1], transcript(9, ...heardA, ...heardB(5)))!;
    const starts = times.map(({ startSeconds }) => startSeconds);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    times.slice(1).forEach(({ startSeconds }, index) => expect(times[index].endSeconds).toBe(startSeconds));
  });

  it('gives null when nothing was heard, or there is nothing to hear', () => {
    expect(segmentTimes([M1, M2], transcript(5, ...heardA))).toBeNull();
    expect(segmentTimes([A], transcript(5))).toBeNull();
    expect(segmentTimes([], transcript(5, ...heardA))).toBeNull();
    expect(segmentTimes(['---'], transcript(5, ...heardA))).toBeNull();
  });

  it('does not change its input', () => {
    const spoken = transcript(6, ...heardA, ...heardB(3));
    const segments = [A, M1, B];
    const frozen = JSON.stringify([spoken, segments]);
    Object.freeze(segments);
    spoken.words.forEach((word) => Object.freeze(word));
    Object.freeze(spoken.words);
    Object.freeze(spoken);
    segmentTimes(segments, spoken);
    expect(JSON.stringify([spoken, segments])).toBe(frozen);
  });
});
