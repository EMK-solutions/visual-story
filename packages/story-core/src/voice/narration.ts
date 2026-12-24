/**
 * A script written to be read aloud: cut into speech segments, and the time of
 * each segment on a recording of it. The principle of the cut: when in doubt,
 * don't cut. A line break repairs a missing cut; nothing repairs a wrong one.
 */
import { LINE_BREAK } from '../speech';
import { alignWords, type LineStatus } from './align';
import type { Transcript } from './transcript';
import { maskSceneLines } from './scene-notes';
import { lineWords } from './word-units';

/** A piece of the author's script with a time of its own: a sentence or a part of one. */
export interface ScriptSegment {
  /** As the author wrote it, without white space at its ends. Never holds a line break. */
  text: string;
  /** The white space of the script before it: spaces within a line, line breaks between lines, an empty line between paragraphs. */
  before: string;
}

export interface TimedSegment {
  text: string;
  startSeconds: number;
  /** The start of the next segment; for the last one the end of the sound. */
  endSeconds: number;
  /** 'missing': not heard, so its time is a guess between its neighbours. */
  status: LineStatus;
}

/** A sentence of up to this many words stays whole. */
export const MAX_SEGMENT_WORDS = 20;
/** A part of a list ("a laptop, a badge and a list") has up to this many words. */
export const MAX_LIST_ITEM_WORDS = 8;
/** A cut leaves at least this many words on both sides. */
const MIN_PART_WORDS = 3;

const CLOSING_MARKS = /["'’”»)\]]+$/;
const OPENING_MARKS = /^["'“‘«(\[]+/;
const SENTENCE_END = /[.?!…]$/;
/** A word ends a part of a sentence: the marks after which a long sentence may be cut. */
const PART_END = /[,;:–—]$/;
/** Marks that end a word of a list item: only the comma that separates the items is allowed. */
const ANY_MARK_END = /[.,;:–—?!…]$/;
const NON_WORD_EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** Never end a sentence, in any case: "Dr. Smith". Written without the final point. */
const ABBREVIATIONS: ReadonlySet<string> = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'vs', 'e.g', 'i.e', 'cf', 'approx', 'nr', 'fig']);
/** Words that start a clause: a good place to cut a long sentence, and never the start of a list item. */
const CLAUSE_WORDS: ReadonlySet<string> = new Set(
  'because but so which while when where whether although though unless until whereas if'.split(' '),
);
/** Words that start a clause in front of the main clause: their first comma ends the clause, not an item. */
const OPENING_WORDS: ReadonlySet<string> = new Set(
  'when while if once after before because since although though as unless until whereas'.split(' '),
);
const JOINING_WORDS: ReadonlySet<string> = new Set(['and', 'or']);

// ---- Words -----------------------------------------------------------------

interface Word {
  text: string;
  /** Position in the trimmed script: from, and up to but not including. */
  from: number;
  to: number;
}

/** The word without marks around it, in lower case. */
const coreOf = (word: string): string => word.replace(NON_WORD_EDGES, '').toLowerCase();
const withoutClosing = (word: string): string => word.replace(CLOSING_MARKS, '');
const withoutOpening = (word: string): string => word.replace(OPENING_MARKS, '');

/** The words of a sentence, as the texts of the sentence, in order. */
type Sentence = readonly string[];

// ---- Segments --------------------------------------------------------------

export function splitSegments(text: string): ScriptSegment[] {
  // Scene lines (`# title`, `> description`) are never spoken: they count as white space.
  const script = maskSceneLines(text).trimEnd();
  const words = [...script.matchAll(/\S+/g)].map((match): Word => ({ text: match[0], from: match.index, to: match.index + match[0].length }));
  let spokenTo = 0;
  return linesOf(words, script).flatMap(segmentsOfLine).map(({ from, to }): ScriptSegment => {
    const segment = { text: script.slice(from, to), before: script.slice(spokenTo, from) };
    spokenTo = to;
    return segment;
  });
}

/** The words of each line: a line break between two words starts a new line. */
function linesOf(words: readonly Word[], script: string): Word[][] {
  const lines: Word[][] = [];
  words.forEach((word, index) => {
    const isNewLine = index === 0 || LINE_BREAK.test(script.slice(words[index - 1].to, word.from));
    if (isNewLine) lines.push([word]);
    else lines[lines.length - 1].push(word);
  });
  return lines;
}

interface Span {
  from: number;
  to: number;
}

/** The sentences of a line, cut where they are long, as spans of the script. */
function segmentsOfLine(line: readonly Word[]): Span[] {
  const texts = line.map((word) => word.text);
  return partsOfLine(texts).map(([first, last]) => ({ from: line[first].from, to: line[last].to }));
}

/** [first, last] positions of the words of each segment. */
function partsOfLine(words: Sentence): [number, number][] {
  return sentenceRanges(words).flatMap(([first, last]) =>
    cutLongSentence(words.slice(first, last + 1)).map(([from, to]): [number, number] => [first + from, first + to]),
  );
}

// ---- Rule 2: sentences -----------------------------------------------------

/** [first, last] of each sentence of a line. */
export function sentenceRanges(words: Sentence): [number, number][] {
  const ranges: [number, number][] = [];
  let first = 0;
  words.forEach((_, index) => {
    if (index + 1 < words.length && endsSentence(words, index, first)) {
      ranges.push([first, index]);
      first = index + 1;
    }
  });
  ranges.push([first, words.length - 1]);
  return ranges;
}

function endsSentence(words: Sentence, index: number, sentenceStart: number): boolean {
  const ending = withoutClosing(words[index]);
  if (!SENTENCE_END.test(ending)) return false;
  const next = withoutOpening(words[index + 1]);
  if (!/^(?:\p{Lu}|\d)/u.test(next)) return false;
  return !isSingleAbbreviationPoint(ending, next, index === sentenceStart);
}

/** One point after a word that is no end: "Dr.", "No. 5", "J.", "U.S.", "1." at the start. */
function isSingleAbbreviationPoint(ending: string, next: string, isFirstWord: boolean): boolean {
  if (!ending.endsWith('.') || ending.endsWith('..')) return false;
  const before = withoutOpening(ending.slice(0, -1));
  if (ABBREVIATIONS.has(before.toLowerCase())) return true;
  if (before.toLowerCase() === 'no' && /^\d/.test(next)) return true;
  if (/^\p{L}$/u.test(before) || /^(?:\p{Lu}\.)+\p{Lu}$/u.test(before)) return true;
  return isFirstWord && /^\d+$/.test(before);
}

// ---- Rules 3 and 4: long sentences -----------------------------------------

/** [first, last] of the parts of one sentence, in the sentence's own positions. */
export function cutLongSentence(sentence: Sentence): [number, number][] {
  const noCut = listPlaces(sentence);
  const parts: [number, number][] = [];
  const cut = (first: number, last: number): void => {
    const place = cutPlace(sentence, first, last, noCut);
    if (last - first + 1 <= MAX_SEGMENT_WORDS || place === null) {
      parts.push([first, last]);
      return;
    }
    cut(first, place - 1);
    cut(place, last);
  };
  cut(0, sentence.length - 1);
  return parts;
}

/** The place, as the position of the word it is before, nearest to the middle of the part; null when there is none. */
function cutPlace(sentence: Sentence, first: number, last: number, noCut: ReadonlySet<number>): number | null {
  const count = last - first + 1;
  const places = range(first + MIN_PART_WORDS, last - MIN_PART_WORDS + 2).filter((place) => !noCut.has(place));
  const ranks = [isAfterMark, isClauseWord, isJoiningWord];
  for (const rank of ranks) {
    const found = places.filter((place) => rank(sentence, place));
    if (found.length === 0) continue;
    const distance = (place: number): number => Math.abs(place - first - count / 2);
    return found.reduce((best, place) => (distance(place) < distance(best) ? place : best));
  }
  return null;
}

const isAfterMark = (sentence: Sentence, place: number): boolean => {
  const before = withoutClosing(sentence[place - 1]);
  return PART_END.test(before) || before === '-';
};
const isClauseWord = (sentence: Sentence, place: number): boolean => CLAUSE_WORDS.has(coreOf(sentence[place]));
const isJoiningWord = (sentence: Sentence, place: number): boolean => JOINING_WORDS.has(coreOf(sentence[place]));

/** The places that lie inside a list: after its commas, and before its "and" or "or". */
function listPlaces(sentence: Sentence): Set<number> {
  const places = new Set<number>();
  const commas = commaWords(sentence);
  sentence.forEach((word, joining) => {
    if (!JOINING_WORDS.has(coreOf(word))) return;
    let itemEnd = joining - 1;
    const earlier = commas.filter((comma) => comma < itemEnd);
    for (let n = earlier.length - 1; n >= 0 && isListItem(sentence, earlier[n] + 1, itemEnd); n -= 1) {
      places.add(earlier[n] + 1).add(joining);
      itemEnd = earlier[n];
    }
  });
  return places;
}

/** The words that end with a comma. The first comma of a sentence that starts with a clause ends that clause, not an item. */
function commaWords(sentence: Sentence): number[] {
  const commas = sentence.flatMap((word, index) => (withoutClosing(word).endsWith(',') ? [index] : []));
  return OPENING_WORDS.has(coreOf(sentence[0])) ? commas.slice(1) : commas;
}

/** A list item: 1 to 8 words, no clause word first, and no mark inside but the comma that ends it. */
function isListItem(sentence: Sentence, first: number, last: number): boolean {
  const count = last - first + 1;
  if (count < 1 || count > MAX_LIST_ITEM_WORDS || CLAUSE_WORDS.has(coreOf(sentence[first]))) return false;
  const inside = sentence.slice(first, last);
  const end = withoutClosing(sentence[last]);
  const isEndOk = !ANY_MARK_END.test(end) || end.endsWith(',');
  return isEndOk && inside.every((word) => !ANY_MARK_END.test(withoutClosing(word)));
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index);
}

// ---- Times -----------------------------------------------------------------

/** When each segment is spoken, or null when none was heard. */
export function segmentTimes(segments: readonly string[], transcript: Transcript): TimedSegment[] | null {
  if (segments.length === 0) return null;
  const { lines } = alignWords(segments, transcript.words);
  const heard = lines.map((line) => (line.words.length > 0 ? { start: line.words[0].startSeconds, end: Math.max(...line.words.map((word) => word.endSeconds)) } : null));
  if (heard.every((place) => place === null)) return null;

  const starts = startsOf(segments, heard, transcript);
  return segments.map((text, index) => ({
    text,
    startSeconds: starts[index],
    endSeconds: index + 1 < segments.length ? starts[index + 1] : transcript.durationSeconds,
    status: lines[index].status,
  }));
}

interface Heard {
  start: number;
  end: number;
}

/** The start of every segment: heard ones where they were said, the others share the gap around them by their words. */
function startsOf(segments: readonly string[], heard: readonly (Heard | null)[], transcript: Transcript): number[] {
  const starts = new Array<number>(segments.length).fill(0);
  let gapFrom = transcript.words[0]?.startSeconds ?? 0;
  let waiting: number[] = [];
  let previousStart = 0;
  const settle = (until: number): void => {
    const weights = waiting.map((index) => Math.max(1, lineWords(segments[index]).length));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const gap = Math.max(0, until - gapFrom);
    let used = 0;
    waiting.forEach((index, n) => {
      starts[index] = Math.max(previousStart, Math.min(until, gapFrom + (gap * used) / total));
      used += weights[n];
    });
    waiting = [];
  };
  heard.forEach((place, index) => {
    if (place === null) {
      waiting.push(index);
      return;
    }
    const start = Math.max(previousStart, place.start);
    settle(start);
    starts[index] = start;
    previousStart = start;
    gapFrom = place.end;
  });
  settle(transcript.durationSeconds);
  return starts;
}
