/**
 * Matches the spoken words to the lines of a story: the best common sequence of
 * both, in order, from one table. Skipped lines, added sentences and repeated
 * words stay unmatched instead of pulling their neighbours out of place.
 */
import { numberValue } from './number-value';
import type { SpokenWord } from './transcript';
import { isFiller, lineWords, wordUnits, type WordUnit } from './word-units';

/** Below this share of its words a line counts as not spoken. */
export const MISSING_SHARE = 1 / 3;
/** Below this share of its words a line is timed, but reported. */
export const WEAK_SHARE = 2 / 3;

export type LineStatus = 'found' | 'weak' | 'missing';

/** `index` is the position in `lineWords` of the line. */
export interface AlignedWord {
  index: number;
  startSeconds: number;
  endSeconds: number;
}

/** A line without words is `found` and has no words. */
export interface AlignedLine {
  status: LineStatus;
  words: AlignedWord[];
}

export interface Alignment {
  /** One per line of the story, in order. */
  lines: AlignedLine[];
  /** One per spoken word: the position of its line, or null when it is not in the story. */
  lineOfWord: (number | null)[];
}

interface StoryUnit extends WordUnit {
  line: number;
}

/** A story unit and the spoken unit that says it, as positions in their lists. */
type Match = readonly [story: number, spoken: number];

// Whole numbers, so that equal scores are really equal.
const SAME_WORD = 30;
const SAME_SHORT_WORD = 20;
const SIMILAR = 24;
const NO_MATCH = 0;
/** One point of these scores in the table: more than the new lines of any script cost together. */
const POINT = 4096;
const RUN_START = -25 * POINT;
/** Only breaks ties: the last word of a line belongs to its line, not to the run of the next one. */
const SAME_LINE = POINT;
/** Only decides between equal scores: words that fit two lines go to the one that has the words around them. */
const NEW_LINE = -1;
const IMPOSSIBLE = -1_000_000_000;

const SHORT_WORD_LETTERS = 3;
/** From this length two letters may differ, below it one. */
const LONG_WORD_LETTERS = 8;
const SMALL_WORD_WEIGHT = 0.5;
const MAX_MISHEARD = 3;
/** A longer silence between two number words: they are two numbers. */
export const NUMBER_PAUSE_SECONDS = 0.3;
const EPSILON = 1e-9;

export function alignWords(lines: readonly string[], words: readonly SpokenWord[]): Alignment {
  const story = lines.flatMap((text, line) => wordUnits(lineWords(text)).map((unit): StoryUnit => ({ ...unit, line })));
  const { spoken, matches: firstMatches } = firstAlignment(story, words);
  const firstShares = foundShares(story, firstMatches, lines.length);
  const kept = story.filter((unit) => firstShares[unit.line] >= MISSING_SHARE);
  // Without the missing lines, the words they had taken are free for the others.
  const keptMatches = kept.length < story.length ? bestMatches(kept, spoken) : firstMatches;
  const shares = foundShares(kept, keptMatches, lines.length);
  const statuses = shares.map((share, line) => statusOf(firstShares[line] < MISSING_SHARE ? 0 : share));

  const heard = kept.filter((unit) => statuses[unit.line] !== 'missing');
  const positions = new Map(heard.map((unit, index) => [unit, index]));
  const matches = keptMatches.flatMap(([i, j]): Match[] => {
    const index = positions.get(kept[i]);
    return index === undefined ? [] : [[index, j]];
  });
  const all = withMisheard(heard, spoken, matches);
  return {
    lines: timedLines(statuses, heard, spoken, all, words),
    lineOfWord: linesOfWords(heard, spoken, all, words.length),
  };
}

// ---- Numbers said side by side ---------------------------------------------

interface FirstAlignment {
  spoken: WordUnit[];
  matches: Match[];
}

/**
 * "…in 2026" and "Three things…" read in one breath give one spoken number, and so
 * do "three, two, one". It is cut where its parts are two numbers that stand side by
 * side in the story, so that the second line does not start on the year.
 */
function firstAlignment(story: readonly StoryUnit[], words: readonly SpokenWord[]): FirstAlignment {
  const texts = words.map((word) => word.text);
  const isPause = (word: number): boolean => word + 1 < words.length && words[word + 1].startSeconds - words[word].endSeconds > NUMBER_PAUSE_SECONDS + EPSILON;
  const cuts = new Set<number>();
  for (;;) {
    const spoken = wordUnits(texts, (word) => isPause(word) || cuts.has(word));
    const matches = bestMatches(story, spoken);
    const more = matches.flatMap(([i, j]) => cutBetweenNumbers(story, i, spoken[j], texts));
    if (more.length === 0) return { spoken, matches };
    // Every cut is a new one, because no unit goes on after a cut: this ends.
    more.forEach((word) => cuts.add(word));
  }
}

/** The word after which this spoken number must be cut: where both sides fit the story, else where one does. None when it is the story's number, or nothing fits. */
function cutBetweenNumbers(story: readonly StoryUnit[], i: number, { key, isNumber, from, to }: WordUnit, texts: readonly string[]): number[] {
  if (!isNumber || from === to || numberValue(key) === numberValue(story[i].key)) return [];
  const valueOf = (first: number, last: number): number | null => {
    const numbers = wordUnits(texts.slice(first, last + 1)).filter((unit) => unit.isNumber);
    return numbers.length === 1 ? numberValue(numbers[0].key) : null;
  };
  const pairs = [i - 1, i].filter((before) => story[before]?.isNumber && story[before + 1]?.isNumber);
  const sidesThatFit = (word: number): number => {
    const [left, right] = [valueOf(from, word), valueOf(word + 1, to)];
    return Math.max(0, ...pairs.map((before) => Number(left === numberValue(story[before].key)) + Number(right === numberValue(story[before + 1].key))));
  };
  const fits = range(from, to).map((word) => ({ word, sides: sidesThatFit(word) }));
  const cut = fits.find(({ sides }) => sides === 2) ?? fits.find(({ sides }) => sides === 1);
  return cut ? [cut.word] : [];
}

function statusOf(share: number): LineStatus {
  if (share < MISSING_SHARE) return 'missing';
  return share < WEAK_SHARE ? 'weak' : 'found';
}

// ---- The table -------------------------------------------------------------

function score(a: WordUnit, b: WordUnit): number {
  if (a.isNumber && b.isNumber) return a.key === b.key ? SAME_WORD : SIMILAR;
  if (a.isNumber || b.isNumber) return NO_MATCH;
  if (a.key === b.key) return a.key.length > SHORT_WORD_LETTERS ? SAME_WORD : SAME_SHORT_WORD;
  return isSimilar(a.key, b.key) ? SIMILAR : NO_MATCH;
}

function isSimilar(a: string, b: string): boolean {
  const shorter = Math.min(a.length, b.length);
  if (shorter <= SHORT_WORD_LETTERS) return false;
  const allowed = shorter >= LONG_WORD_LETTERS ? 2 : 1;
  return Math.abs(a.length - b.length) <= allowed && wrongLetters(a, b) <= allowed;
}

/** Numbers by their value ("26", "twenty six"); other words equal, or as similar as a transcription can make them. */
export function isSameWord(a: WordUnit, b: WordUnit): boolean {
  if (a.key === b.key) return true;
  if (!a.isNumber && !b.isNumber) return isSimilar(a.key, b.key);
  const value = a.isNumber && b.isNumber ? numberValue(a.key) : null;
  return value !== null && value === numberValue(b.key);
}

/** How many letters are wrong, missing, added, or swapped with their neighbour. */
function wrongLetters(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      let best = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      const isSwapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      if (isSwapped) best = Math.min(best, beforeLast[j - 2] + 1);
      row.push(best);
    }
    beforeLast = last;
    last = row;
  }
  return last[b.length];
}

interface Table {
  width: number;
  /** Best total of the first i story and j spoken units. */
  best: Int32Array;
  /** The same when the last of both are matched to each other; `IMPOSSIBLE` when they can't be. */
  matched: Int32Array;
  /** The best total whose last match is in the line of story unit i, at that unit or before it. */
  inLine: Int32Array;
}

/** Is story unit i in the line of the unit before it? */
const isSameLine = (story: readonly StoryUnit[], i: number): boolean => i > 0 && story[i - 1].line === story[i].line;

/** What it adds that story unit i goes on with the run of the unit before it. */
const runOn = (story: readonly StoryUnit[], i: number): number => (isSameLine(story, i) ? SAME_LINE : NEW_LINE);

/** The scores of a story unit against all spoken ones. Comparing two words is slow and texts repeat their words, so each pair of keys is compared once. */
function scoresAgainst(spoken: readonly WordUnit[]): (unit: WordUnit) => Int8Array {
  const places = new Map<string, number>();
  const different: WordUnit[] = [];
  const placeOf = spoken.map((unit) => {
    const known = places.get(unit.key);
    if (known !== undefined) return known;
    places.set(unit.key, different.length);
    different.push(unit);
    return different.length - 1;
  });
  const rows = new Map<string, Int8Array>();
  return (unit) => {
    const known = rows.get(unit.key);
    if (known) return known;
    const scores = different.map((other) => score(unit, other));
    const row = new Int8Array(placeOf.length);
    for (let j = 0; j < row.length; j += 1) row[j] = scores[placeOf[j]];
    rows.set(unit.key, row);
    return row;
  };
}

function fillTable(story: readonly StoryUnit[], spoken: readonly WordUnit[]): Table {
  const width = spoken.length + 1;
  const best = new Int32Array((story.length + 1) * width);
  const matched = new Int32Array(best.length).fill(IMPOSSIBLE);
  const inLine = new Int32Array(best.length).fill(IMPOSSIBLE);
  const scoresOf = scoresAgainst(spoken);
  for (let i = 1; i <= story.length; i += 1) {
    const bonus = runOn(story, i - 1);
    const goesOn = isSameLine(story, i - 1);
    const scores = scoresOf(story[i - 1]);
    for (let j = 1; j <= spoken.length; j += 1) {
      const cell = i * width + j;
      const above = cell - width;
      const gain = scores[j - 1];
      if (gain !== NO_MATCH) {
        const start = Math.max(best[above - 1] + NEW_LINE, goesOn ? inLine[above - 1] : IMPOSSIBLE) + RUN_START;
        matched[cell] = gain * POINT + Math.max(matched[above - 1] + bonus, start);
      }
      best[cell] = Math.max(matched[cell], best[above], best[cell - 1]);
      inLine[cell] = Math.max(matched[cell], goesOn ? inLine[above] : IMPOSSIBLE, inLine[cell - 1]);
    }
  }
  return { width, best, matched, inLine };
}

/**
 * The best common sequence. Read back from the end, and a spoken unit is skipped
 * only when that loses nothing, so of two equal copies the later one counts:
 * whoever repeats a word means the second.
 */
function bestMatches(story: readonly StoryUnit[], spoken: readonly WordUnit[]): Match[] {
  const { width, best, matched, inLine } = fillTable(story, spoken);
  const matches: Match[] = [];
  let i = story.length;
  let j = spoken.length;
  let isInRun = false;
  /** Where the match before this one is looked for: anywhere, or only in the line of the last one. */
  let totals = best;
  while (i > 0 && j > 0) {
    const cell = i * width + j;
    if (isInRun || (totals[cell] > 0 && matched[cell] === totals[cell])) {
      matches.push([i - 1, j - 1]);
      const before = cell - width - 1;
      const staysInLine = isSameLine(story, i - 1) && inLine[before] > best[before] + NEW_LINE;
      const start = (staysInLine ? inLine[before] : best[before] + NEW_LINE) + RUN_START;
      isInRun = matched[before] + runOn(story, i - 1) >= start;
      totals = staysInLine ? inLine : best;
      i -= 1;
      j -= 1;
    } else if (totals[cell - width] === totals[cell]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  return matches.reverse();
}

// ---- Lines -----------------------------------------------------------------

/** Per line, how much of it was found. Small words count half; a line without words is found. */
function foundShares(story: readonly StoryUnit[], matches: readonly Match[], lineCount: number): number[] {
  const weight = (unit: WordUnit): number =>
    unit.isNumber || unit.key.length > SHORT_WORD_LETTERS ? 1 : SMALL_WORD_WEIGHT;
  const total = new Array<number>(lineCount).fill(0);
  const found = new Array<number>(lineCount).fill(0);
  for (const unit of story) total[unit.line] += weight(unit);
  for (const [index] of matches) found[story[index].line] += weight(story[index]);
  return total.map((sum, line) => (sum === 0 ? 1 : found[line] / sum));
}

/**
 * Between two neighbouring matches, as many story words as spoken words without
 * a match are the same words, misheard. They give times, not a better share.
 */
function withMisheard(story: readonly StoryUnit[], spoken: readonly WordUnit[], matches: readonly Match[]): Match[] {
  const all: Match[] = [];
  let [nextStory, nextSpoken] = [0, 0];
  for (const match of [...matches, [story.length, spoken.length] as const]) {
    const unheard = range(nextStory, match[0]);
    const unknown = range(nextSpoken, match[1]).filter((j) => !isFiller(spoken[j].key));
    if (unheard.length === unknown.length && unheard.length <= MAX_MISHEARD) {
      unheard.forEach((i, index) => all.push([i, unknown[index]]));
    }
    if (match[0] < story.length) all.push(match);
    [nextStory, nextSpoken] = [match[0] + 1, match[1] + 1];
  }
  return all;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index);
}

function linesOfWords(
  story: readonly StoryUnit[],
  spoken: readonly WordUnit[],
  matches: readonly Match[],
  wordCount: number,
): (number | null)[] {
  const lineOfWord = new Array<number | null>(wordCount).fill(null);
  for (const [i, j] of matches) {
    for (const word of range(spoken[j].from, spoken[j].to + 1)) lineOfWord[word] ??= story[i].line;
  }
  return lineOfWord;
}

// ---- Times -----------------------------------------------------------------

interface StoryWord {
  line: number;
  index: number;
  /** The spoken words that say it, in order. */
  spokenWords: number[];
}

/** A story word lasts from the first to the last spoken word of its units. */
function timedLines(
  statuses: readonly LineStatus[],
  story: readonly StoryUnit[],
  spoken: readonly WordUnit[],
  matches: readonly Match[],
  words: readonly SpokenWord[],
): AlignedLine[] {
  const storyWords = spokenStoryWords(story, spoken, matches);
  const sharedBy = new Map<number, StoryWord[]>();
  for (const storyWord of storyWords) {
    for (const word of storyWord.spokenWords) sharedBy.set(word, [...(sharedBy.get(word) ?? []), storyWord]);
  }
  /** A spoken word that covers several story words is split evenly between them. */
  const edge = (word: number, storyWord: StoryWord, side: 0 | 1): number => {
    const { startSeconds, endSeconds } = words[word];
    const sharers = sharedBy.get(word) ?? [];
    const share = (sharers.indexOf(storyWord) + side) / sharers.length;
    return share === 1 ? endSeconds : startSeconds + (endSeconds - startSeconds) * share;
  };
  const lines = statuses.map((status): AlignedLine => ({ status, words: [] }));
  for (const storyWord of storyWords) {
    const { line, index, spokenWords } = storyWord;
    lines[line].words.push({
      index,
      startSeconds: edge(spokenWords[0], storyWord, 0),
      endSeconds: edge(spokenWords[spokenWords.length - 1], storyWord, 1),
    });
  }
  return lines;
}

/** Every story word with a match, in order, with the spoken words of all its units. */
function spokenStoryWords(story: readonly StoryUnit[], spoken: readonly WordUnit[], matches: readonly Match[]): StoryWord[] {
  const found = new Map<string, StoryWord>();
  for (const [i, j] of matches) {
    const { line, from, to } = story[i];
    const count = to - from + 1;
    const spokenCount = spoken[j].to - spoken[j].from + 1;
    for (const k of range(0, count)) {
      // A number of several words on both sides: each story word takes its part of the spoken ones.
      const first = spoken[j].from + Math.floor((k * spokenCount) / count);
      const last = Math.max(first, spoken[j].from + Math.floor(((k + 1) * spokenCount) / count) - 1);
      const key = `${line}:${from + k}`;
      const storyWord = found.get(key) ?? { line, index: from + k, spokenWords: [] };
      const added = range(first, last + 1).filter((word) => !storyWord.spokenWords.includes(word));
      found.set(key, { ...storyWord, spokenWords: [...storyWord.spokenWords, ...added] });
    }
  }
  return [...found.values()];
}
