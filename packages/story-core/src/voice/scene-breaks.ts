/**
 * Cuts the words of a recording into sentences: the pieces a scene can start with. Together they are the recording,
 * without a gap. The marks of the transcript come first; pauses help where it has none.
 */
import { withRecordedWords } from './compare-words';
import { cutLongSentence, MAX_SEGMENT_WORDS, sentenceRanges } from './narration';
import { cutBefore } from './parts';
import type { SpokenWord, Transcript } from './transcript';
import { spokenUnits } from './word-differences';

/** A sentence of a recording, or a part of a long one: the smallest piece a scene can start with. */
export interface SpokenSentence {
  /** Positions in `transcript.words`, both included. */
  firstWord: number;
  lastWord: number;
  /** What was said, without sounds such as "um". */
  text: string;
  /** Its stretch of the recording. The end is exactly the start of the next one. */
  fromSeconds: number;
  toSeconds: number;
  /** The silence before its first word; 0 for the first sentence. */
  pauseSeconds: number;
}

/** A pause of this length can end a sentence that is too long. */
export const SENTENCE_PAUSE_SECONDS = 0.5;
/** No sentence is cut with more words. One without a word of its own, or without length, may still join it. */
export const MAX_SENTENCE_WORDS = 40;
/** A cut at a pause leaves at least this many words on both sides. */
const MIN_PART_WORDS = 3;
const EPSILON = 1e-9;

/** [first, last] positions of words, both included. */
type Span = readonly [first: number, last: number];

export function spokenSentences(transcript: Transcript): SpokenSentence[] {
  const { words } = transcript;
  if (words.length === 0) return [];
  const texts = words.map(({ text }) => text.trim());
  const spans = sentenceRanges(texts)
    .flatMap((span) => cutWhile(span, MAX_SEGMENT_WORDS, (part) => longestPause(words, part, SENTENCE_PAUSE_SECONDS)))
    .flatMap(([first, last]) => cutLongSentence(texts.slice(first, last + 1)).map(([from, to]): Span => [first + from, first + to]))
    .flatMap((span) => cutWhile(span, MAX_SENTENCE_WORDS, (part) => longestPause(words, part, 0) ?? middleOf(part)));
  return playableSpans(spans, transcript).map(([firstWord, lastWord]) => ({
    firstWord,
    lastWord,
    text: textOf(words.slice(firstWord, lastWord + 1)),
    fromSeconds: cutBefore(transcript, firstWord),
    toSeconds: cutBefore(transcript, lastWord + 1),
    pauseSeconds: pauseBefore(words, firstWord),
  }));
}

/** The silence before a word; 0 before the first one. */
const pauseBefore = (words: readonly SpokenWord[], index: number): number =>
  index === 0 ? 0 : Math.max(0, words[index].startSeconds - words[index - 1].endSeconds);

// ---- Cutting -----------------------------------------------------------------

const countOf = ([first, last]: Span): number => last - first + 1;

/** Cuts a span of more than `most` words before the word `placeOf` names, and its halves again. Null: it stays whole. */
function cutWhile(whole: Span, most: number, placeOf: (span: Span) => number | null): Span[] {
  const done: Span[] = [];
  // A list and not a function that calls itself: pauses that get shorter would nest thousands of calls.
  const open: Span[] = [whole];
  for (let span = open.pop(); span !== undefined; span = open.pop()) {
    const place = countOf(span) > most ? placeOf(span) : null;
    if (place === null) done.push(span);
    else open.push([place, span[1]], [span[0], place - 1]);
  }
  return done;
}

/** The word after the longest pause of at least `atLeast` seconds, the first of equal ones; null without a pause. */
function longestPause(words: readonly SpokenWord[], [first, last]: Span, atLeast: number): number | null {
  let place: number | null = null;
  let longest = 0;
  for (let index = first + MIN_PART_WORDS; index <= last - MIN_PART_WORDS + 1; index += 1) {
    const pause = pauseBefore(words, index);
    if (pause <= longest + EPSILON || pause < atLeast - EPSILON) continue;
    place = index;
    longest = pause;
  }
  return place;
}

const middleOf = (span: Span): number => span[0] + Math.ceil(countOf(span) / 2);

/** A span without a word, or without length, goes to the next one, the last to the one before. */
function playableSpans(spans: readonly Span[], transcript: Transcript): Span[] {
  const kept: Span[] = [];
  let waitingFrom: number | null = null;
  for (const [start, last] of spans) {
    const first: number = waitingFrom ?? start;
    const hasLength = cutBefore(transcript, last + 1) - cutBefore(transcript, first) > EPSILON;
    const isPlayable = hasLength && spokenUnits(transcript.words.slice(first, last + 1)).length > 0;
    if (isPlayable) kept.push([first, last]);
    waitingFrom = isPlayable ? null : first;
  }
  const end = kept.pop();
  if (end === undefined) return [];
  return [...kept, waitingFrom === null ? end : [end[0], transcript.words.length - 1]];
}

// ---- Text --------------------------------------------------------------------

const STARTS_WITH_CAPITAL = /^[^\p{L}\p{N}]*\p{Lu}/u;
const SENTENCE_END = /[.?!…]+["'’”»)\]]*$/;
const PART_END = /[,;:–—]$/;

/** The words as text. Words that are left out at an end hand on their capital and their end mark. */
function textOf(words: readonly SpokenWord[]): string {
  const units = spokenUnits(words);
  const leftOutFirst = words.slice(0, units[0].from);
  const leftOutLast = words.slice(units[units.length - 1].to + 1);
  const text = withRecordedWords('', words);
  const started = leftOutFirst.length > 0 && STARTS_WITH_CAPITAL.test(leftOutFirst[0].text) ? withCapital(text) : text;
  const mark = leftOutLast.flatMap((word) => SENTENCE_END.exec(word.text.trim())?.[0] ?? []).at(-1);
  return mark === undefined || SENTENCE_END.test(started) ? started : started.replace(PART_END, '') + mark;
}

const withCapital = (text: string): string =>
  text.replace(/^([^\p{L}\p{N}]*)(\p{Ll})/u, (_, marks: string, letter: string) => marks + letter.toUpperCase());
