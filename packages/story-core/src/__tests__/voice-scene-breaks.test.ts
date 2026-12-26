import { describe, expect, it } from 'vitest';
import { splitSegments, spokenSentences, transcriptSchema, wordDifferences, wordsOfPart, type SpokenSentence, type SpokenWord, type Transcript } from '../index';
import { voiceTranscript } from '../fixtures/data-sets/voice';

const WORD_SECONDS = 0.4;
const VOICE_SETS = ['voice-across-scenes', 'voice-clean-read', 'voice-pauses', 'voice-quick-list', 'voice-still-picture'] as const;

/** Words of 0.4 s without gaps; `pauses`: seconds of silence after a word, by its count from 1. */
function said(text: string | readonly string[], pauses: Readonly<Record<number, number>> = {}): Transcript {
  let end = 0;
  const words = (typeof text === 'string' ? text.split(' ') : text).map((word, index): SpokenWord => {
    const startSeconds = end + (pauses[index] ?? 0);
    end = startSeconds + WORD_SECONDS;
    return { text: word, startSeconds, endSeconds: end };
  });
  return { words, durationSeconds: end };
}

/** `count` words without marks: "w1 w2 …", with other words at the places given (from 1). */
const plain = (count: number, others: Readonly<Record<number, string>> = {}): string[] =>
  Array.from({ length: count }, (_, index) => others[index + 1] ?? `w${index + 1}`);

const textsOf = (transcript: Transcript): string[] => spokenSentences(transcript).map(({ text }) => text);
const countsOf = (transcript: Transcript): number[] => spokenSentences(transcript).map(({ firstWord, lastWord }) => lastWord - firstWord + 1);

/** Each word in exactly one sentence, in order; the stretches are the recording without a gap. */
function expectWhole(sentences: readonly SpokenSentence[], transcript: Transcript): void {
  expect(sentences[0].firstWord).toBe(0);
  expect(sentences[0].fromSeconds).toBe(0);
  expect(sentences.at(-1)?.lastWord).toBe(transcript.words.length - 1);
  expect(sentences.at(-1)?.toSeconds).toBe(transcript.durationSeconds);
  sentences.slice(1).forEach((sentence, index) => {
    expect(sentence.firstWord).toBe(sentences[index].lastWord + 1);
    expect(sentence.fromSeconds).toBe(sentences[index].toSeconds);
  });
  sentences.forEach(({ text, fromSeconds, toSeconds }) => {
    expect(text).not.toBe('');
    expect(toSeconds).toBeGreaterThan(fromSeconds);
  });
}

describe.each(VOICE_SETS)('the sentences of %s', (setId) => {
  const transcript = voiceTranscript(setId);
  const sentences = spokenSentences(transcript);

  it('are the whole recording, in order', () => {
    expectWhole(sentences, transcript);
  });

  it('play exactly their words and say them', () => {
    for (const { firstWord, lastWord, fromSeconds, toSeconds, text } of sentences) {
      const words = transcript.words.slice(firstWord, lastWord + 1);
      expect(wordsOfPart(transcript, { recordingId: 'r', fromSeconds, toSeconds })).toEqual(words);
      expect(wordDifferences([text], words)).toBe(0);
    }
    const script = splitSegments(sentences.map(({ text }) => text).join('\n'));
    expect(wordDifferences(script.map(({ text }) => text), transcript.words)).toBe(0);
  });
});

describe('cuts at marks', () => {
  it('where a sentence ends, not after an abbreviation or before a small letter', () => {
    expect(textsOf(said('Dr. Smith came. It rained.'))).toEqual(['Dr. Smith came.', 'It rained.']);
    expect(textsOf(said('It rained. then it stopped.'))).toEqual(['It rained. then it stopped.']);
  });

  it('and never at a pause in a sentence that is short enough', () => {
    const words = plain(18, { 1: 'We', 18: 'end.' });
    expect(countsOf(said(words, { 9: 2 }))).toEqual([18]);
  });
});

describe('cuts at pauses', () => {
  it('speech without marks', () => {
    expect(countsOf(said(plain(60), { 15: 0.6, 38: 0.6 }))).toEqual([15, 23, 22]);
  });

  it('only from half a second on', () => {
    expect(countsOf(said(plain(30), { 15: 0.4 }))).toEqual([30]);
    expect(countsOf(said(plain(30), { 15: 0.5 }))).toEqual([15, 15]);
  });

  it('with three words on both sides', () => {
    expect(countsOf(said(plain(30), { 2: 0.9 }))).toEqual([30]);
    expect(countsOf(said(plain(30), { 3: 0.9 }))).toEqual([3, 27]);
    expect(countsOf(said(plain(30), { 27: 0.9 }))).toEqual([27, 3]);
    expect(countsOf(said(plain(30), { 28: 0.9 }))).toEqual([30]);
  });

  it('at the longest, and at the first of equal ones', () => {
    expect(countsOf(said(plain(30), { 12: 0.6, 18: 0.9 }))).toEqual([18, 12]);
    expect(countsOf(said(plain(30), { 12: 0.6, 18: 0.6 }))).toEqual([12, 18]);
  });
});

describe('cuts long speech without a pause', () => {
  it('at a comma or a clause word', () => {
    expect(countsOf(said(plain(30, { 14: 'late,' })))).toEqual([14, 16]);
    expect(countsOf(said(plain(30, { 16: 'because' })))).toEqual([15, 15]);
  });

  it('in the middle when there is nothing else', () => {
    const transcript = said(Array.from({ length: 500 }, () => 'one'));
    const counts = countsOf(transcript);
    expect(Math.max(...counts)).toBeLessThanOrEqual(40);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(3);
    expectWhole(spokenSentences(transcript), transcript);
  });

  it('at a short pause before the middle', () => {
    expect(countsOf(said(plain(50), { 20: 0.1 }))).toEqual([20, 30]);
  });
});

describe('sounds of thinking', () => {
  it.each([
    ['Um, so we start.', 'So we start.'],
    ['We are done, um.', 'We are done.'],
    ['Are we done, um?', 'Are we done?'],
    ['So, um, we go', 'So, we go'],
    ['um so we start', 'so we start'],
  ])('are left out: %s', (spoken, text) => {
    expect(textsOf(said(spoken))).toEqual([text]);
  });

  it('go to the next sentence, at the end to the one before', () => {
    const between = said('It rained. Um. We left.');
    expect(textsOf(between)).toEqual(['It rained.', 'We left.']);
    expect(countsOf(between)).toEqual([2, 3]);
    const atEnd = said('It rained. We left. Um.');
    expect(textsOf(atEnd)).toEqual(['It rained.', 'We left.']);
    expect(countsOf(atEnd)).toEqual([2, 3]);
    expectWhole(spokenSentences(atEnd), atEnd);
  });

  it('alone make no sentence', () => {
    expect(spokenSentences(said('Um. Uh.'))).toEqual([]);
    expect(spokenSentences({ words: [], durationSeconds: 3 })).toEqual([]);
  });
});

it('keeps numbers apart that were said apart', () => {
  expect(textsOf(said('three two', { 1: 0.5 }))).toEqual(['three, two']);
});

it('keeps a last word without length in a sentence', () => {
  const { words, durationSeconds } = said('It rained. We left.');
  const transcript = { words: [...words, { text: 'Yes.', startSeconds: durationSeconds, endSeconds: durationSeconds }], durationSeconds };
  expect(textsOf(transcript)).toEqual(['It rained.', 'We left. Yes.']);
  expectWhole(spokenSentences(transcript), transcript);
});

it('says how long the silence before a sentence is', () => {
  const pauses = spokenSentences(said('It rained. We left. Then sun.', { 0: 1, 2: 2.1 })).map(({ pauseSeconds }) => pauseSeconds);
  expect(pauses[0]).toBe(0);
  expect(pauses[1]).toBeCloseTo(2.1, 9);
  expect(pauses[2]).toBe(0);
});

it('does not change its input', () => {
  const transcript = said(plain(60, { 1: 'Um,' }), { 15: 0.6 });
  const before = JSON.stringify(transcript);
  spokenSentences(transcript);
  expect(JSON.stringify(transcript)).toBe(before);
});

/** Under 0.4 s on a desktop computer; the limit leaves room for a CI runner that tests every package at once. */
const LONG_SCRIPT_MS = 3000;

it('cuts 9,000 words without a long wait', () => {
  // Pauses that get shorter: every cut takes only a few words off.
  const pauses = Object.fromEntries(Array.from({ length: 3000 }, (_, index) => [index * 3, 4 - index / 1000]));
  const transcripts = [said(plain(9000)), said(plain(9000), pauses)];
  expect(transcripts.every((transcript) => transcriptSchema.safeParse(transcript).success)).toBe(true);
  transcripts.forEach((transcript) => {
    const started = Date.now();
    const sentences = spokenSentences(transcript);
    expect(Date.now() - started).toBeLessThan(LONG_SCRIPT_MS);
    expectWhole(sentences, transcript);
  });
});
