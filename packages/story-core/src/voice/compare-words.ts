/**
 * The script of a scene beside what was said, and the script with the recorded words. Both read the way back through the
 * table that `wordDifferences` counts with, so there are no differing pieces exactly when it counts none.
 */
import { isSameWord } from './align';
import { splitSegments } from './narration';
import type { SpokenWord } from './transcript';
import { changeTable, spokenUnits, withoutFillers } from './word-differences';
import { LINE_BREAK } from '../speech';
import { lineWords, wordUnits, type WordUnit } from './word-units';

/** A stretch of the script, with the white space before its words, and what was said there. */
export interface WordPiece {
  isSame: boolean;
  /** Empty: the words were added. */
  script: string;
  /** Empty: the words were left out. */
  said: string;
}

interface ScriptWord {
  text: string;
  /** What stands before it: white space, and lines that are not spoken. */
  before: string;
  segment: number;
}

interface Script {
  words: ScriptWord[];
  /** The text of each segment. */
  segments: string[];
  /** What stands after the last word. */
  after: string;
}

/** A unit of the script beside the spoken one that stands for it. Null on one side: added or left out. */
interface Pair {
  script: WordUnit | null;
  said: WordUnit | null;
  isSame: boolean;
}

/** Words that belong together, as positions in their lists. */
interface Block {
  isSame: boolean;
  script: number[];
  /** Without sounds of thinking. */
  said: number[];
  /** The spoken word that takes the place of a script word. */
  standsFor: ReadonlyMap<number, number>;
}

interface Comparison {
  script: Script;
  said: readonly SpokenWord[];
  spoken: readonly WordUnit[];
  blocks: Block[];
}

/** The script beside what was said, in order. The `script` of all pieces together is the script, letter for letter. */
export function compareWords(speech: string, said: readonly SpokenWord[]): WordPiece[] {
  return piecesOf(compared(speech, said));
}

/** The script with the words that were said. Words that are the same stay as the author wrote them. */
export function withRecordedWords(speech: string, said: readonly SpokenWord[]): string {
  const comparison = compared(speech, said);
  if (comparison.blocks.every(({ isSame }) => isSame)) return speech;
  const { tokens, rest } = withoutLineSigns(writtenTokens(comparison));
  const marked = withNumbersApart(withSentenceMarks(tokens, comparison.script), comparison.spoken);
  return marked.map(({ before, text }) => before + text).join('') + rest;
}

const wordText = ({ text }: SpokenWord): string => lineWords(text).join(' ');

// ---- Comparing -------------------------------------------------------------------

function compared(speech: string, said: readonly SpokenWord[]): Comparison {
  const script = scriptOf(speech);
  const units = unitsOf(script);
  const spoken = spokenUnits(said);
  const blocks = blocksOf(pairsOf(units, spoken)).map(blockOf);
  return { script, said, spoken, blocks: withSilentWords(blocks, script.words) };
}

function scriptOf(speech: string): Script {
  const segments = splitSegments(speech);
  let end = 0;
  const words = segments.flatMap(({ text, before }, segment) => {
    const start = end + before.length;
    return [...text.matchAll(/\S+/g)].map((match): ScriptWord => {
      const from = start + match.index;
      // From the speech and not from the segment, which has lines that are not spoken as white space.
      const word = { text: match[0], before: speech.slice(end, from), segment };
      end = from + match[0].length;
      return word;
    });
  });
  return { words, segments: segments.map(({ text }) => text), after: speech.slice(end) };
}

/** The units of every segment, with the positions of their words in the whole script. */
function unitsOf({ segments }: Script): WordUnit[] {
  let first = 0;
  return segments.flatMap((text) => {
    const words = lineWords(text);
    const offset = first;
    first += words.length;
    return withoutFillers(wordUnits(words)).map((unit) => ({ ...unit, from: unit.from + offset, to: unit.to + offset }));
  });
}

/** The way back through the table. Of equal ways the one that keeps words side by side: changed before left out before added. */
function pairsOf(script: readonly WordUnit[], said: readonly WordUnit[]): Pair[] {
  const table = changeTable(script, said);
  const pairs: Pair[] = [];
  let i = script.length;
  let j = said.length;
  while (i > 0 || j > 0) {
    const isSame = i > 0 && j > 0 && isSameWord(script[i - 1], said[j - 1]);
    if (i > 0 && j > 0 && table[i][j] === table[i - 1][j - 1] + (isSame ? 0 : 1)) {
      i -= 1;
      j -= 1;
      pairs.push({ script: script[i], said: said[j], isSame });
    } else if (i > 0 && table[i][j] === table[i - 1][j] + 1) {
      i -= 1;
      pairs.push({ script: script[i], said: null, isSame: false });
    } else {
      j -= 1;
      pairs.push({ script: null, said: said[j], isSame: false });
    }
  }
  return pairs.reverse();
}

/** Cut where no word goes on, on either side: "don't" beside "do" is one changed word, not one that is the same and one left out. */
function blocksOf(pairs: readonly Pair[]): Pair[][] {
  const nextScript = nextWords(pairs.map(({ script }) => script));
  const nextSaid = nextWords(pairs.map(({ said }) => said));
  const blocks: Pair[][] = [];
  let lastScript = -1;
  let lastSaid = -1;
  pairs.forEach((pair, index) => {
    if (lastScript < nextScript[index] && lastSaid < nextSaid[index]) blocks.push([pair]);
    else blocks[blocks.length - 1].push(pair);
    lastScript = pair.script?.to ?? lastScript;
    lastSaid = pair.said?.to ?? lastSaid;
  });
  return blocks;
}

/** For each place the first word of the unit there, or of the next one. */
function nextWords(units: readonly (WordUnit | null)[]): number[] {
  let next = Infinity;
  const fromEnd = [...units].reverse().map((unit) => {
    next = unit?.from ?? next;
    return next;
  });
  return fromEnd.reverse();
}

function blockOf(pairs: readonly Pair[]): Block {
  const script = wordsBetween(pairs.flatMap((pair) => pair.script ?? []));
  const saidUnits = pairs.flatMap((pair) => pair.said ?? []);
  const isWord = new Set(saidUnits.flatMap((unit) => wordsBetween([unit])));
  return { isSame: pairs.every(({ isSame }) => isSame), script, said: wordsBetween(saidUnits).filter((word) => isWord.has(word)), standsFor: standIns(pairs) };
}

/** The spoken word that takes the place of a script word: one for one. A number that was said in one go is never torn apart. */
function standIns(pairs: readonly Pair[]): Map<number, number> {
  const standsFor = new Map<number, number>();
  let lastTaken = -1;
  let last: WordUnit | null = null;
  for (const { script, said } of pairs) {
    if (!said) continue;
    const isInsideNumber = last !== null && last.from < said.from && last.to >= said.from;
    if (script && !isInsideNumber && !standsFor.has(said.from) && script.from !== lastTaken) {
      lastTaken = script.from;
      standsFor.set(said.from, lastTaken);
    }
    last = said;
  }
  return standsFor;
}

function wordsBetween(units: readonly WordUnit[]): number[] {
  if (units.length === 0) return [];
  const first = units[0].from;
  return Array.from({ length: units[units.length - 1].to - first + 1 }, (_, index) => first + index);
}

/**
 * The blocks with the words of the script that are not compared: signs such as "—" and sounds of thinking. They stay
 * with a neighbour that stays, and go when both neighbours change.
 */
function withSilentWords(blocks: readonly Block[], words: readonly ScriptWord[]): Block[] {
  const inScript = blocks.filter(({ script }) => script.length > 0);
  const silent = (before: Block | undefined, after: Block | undefined): Block[] => {
    const first = before ? before.script[before.script.length - 1] + 1 : 0;
    const neighbours = [before, after].filter((block) => block !== undefined);
    const isNear = neighbours.length === 0 || neighbours.some(({ isSame }) => isSame);
    return words.slice(first, after ? after.script[0] : words.length).map((_, index) => ({ isSame: isNear, script: [first + index], said: [], standsFor: new Map() }));
  };
  let place = 0;
  return [
    ...silent(undefined, inScript[0]),
    ...blocks.flatMap((block) => {
      if (block.script.length === 0) return [block];
      place += 1;
      return [block, ...silent(block, inScript[place])];
    }),
  ];
}

// ---- Pieces ----------------------------------------------------------------------

function piecesOf({ script, said, blocks }: Comparison): WordPiece[] {
  const pieces: WordPiece[] = [];
  for (const block of blocks) {
    const text = block.script.map((word) => script.words[word].before + script.words[word].text).join('');
    const heard = block.said.map((word) => wordText(said[word])).join(' ');
    const last = pieces[pieces.length - 1];
    if (last?.isSame === block.isSame) pieces[pieces.length - 1] = { ...last, script: last.script + text, said: [last.said, heard].filter((words) => words !== '').join(' ') };
    else pieces.push({ isSame: block.isSame, script: text, said: heard });
  }
  return withEnd(pieces, script.after);
}

/** What stands after the last word goes with it. A script without words is a piece of its own. */
function withEnd(pieces: readonly WordPiece[], after: string): WordPiece[] {
  if (after === '') return [...pieces];
  const last = pieces.map(({ script }) => script !== '').lastIndexOf(true);
  if (last < 0) return [{ isSame: true, script: after, said: '' }, ...pieces];
  return pieces.map((piece, index) => (index === last ? { ...piece, script: piece.script + after } : piece));
}

// ---- The script with the recorded words --------------------------------------------

/** A word of the new script. */
interface Token {
  text: string;
  before: string;
  segment: number;
  block: Block;
  /** The spoken word in place of what the author wrote; null for a word that stays. */
  saidWord: number | null;
}

/** The new script; `rest`: what stands after its last word. */
interface Written {
  tokens: Token[];
  rest: string;
}

function writtenTokens({ script, said, blocks }: Comparison): Written {
  const gaps = script.words.map(({ before }) => before);
  const tokens: Token[] = [];
  let next = 0;
  /** What stood before the words that were left out since the last token. */
  let gap: string | null = null;
  const passTo = (word: number): void => {
    for (; next < word; next += 1) gap = gap === null ? gaps[next] : joinedGap(gap, gaps[next], { isStart: tokens.length === 0 });
  };
  const add = (text: string, block: Block, saidWord: number | null): void => {
    tokens.push({ text, before: gap ?? ' ', segment: script.words[Math.max(0, next - 1)]?.segment ?? -1, block, saidWord });
    gap = null;
  };
  for (const block of blocks) {
    if (block.isSame) {
      block.script.forEach((word) => {
        passTo(word + 1);
        add(script.words[word].text, block, null);
      });
      continue;
    }
    for (const word of block.said) {
      const replaced = block.standsFor.get(word);
      if (replaced !== undefined) passTo(replaced + 1);
      else if (tokens.length === 0 && gap === null) {
        // The first word of all: it takes the start of the script.
        gap = gaps.length > 0 ? gaps[0] : startAfter(script.after);
        gaps[0] = ' ';
      }
      add(wordText(said[word]), block, word);
    }
    if (block.script.length > 0) passTo(block.script[block.script.length - 1] + 1);
  }
  if (script.words.length === 0) return { tokens, rest: '' };
  return { tokens, rest: gap === null ? script.after : joinedGap(gap, script.after, { isStart: tokens.length === 0, isEnd: true }) };
}

const LINE_BREAKS = /\r\n|[\r\n\u2028\u2029]/g;
const breaksIn = (gap: string): number => gap.match(LINE_BREAKS)?.length ?? 0;
/** The one with more line breaks; the first of equal ones. */
const strongerGap = (first: string, second: string): string => (breaksIn(second) > breaksIn(first) ? second : first);

/** Lines that are not spoken, for a script that has only them: the first word starts a line of its own. */
const startAfter = (lines: string): string => (lines.trim() === '' || /[\r\n\u2028\u2029]\s*$/.test(lines) ? lines : `${lines}\n`);

/** A gap as the white space before its unspoken lines, those lines, and the white space after them. */
function gapParts(gap: string): { lead: string; lines: string; tail: string } {
  const lines = gap.trim();
  const start = gap.indexOf(lines);
  return { lead: gap.slice(0, start), lines, tail: gap.slice(start + lines.length) };
}

/** Two gaps become one when the words between them go: one line break stays of two, and every line that is not spoken. */
function joinedGap(first: string, second: string, { isStart = false, isEnd = false }: { isStart?: boolean; isEnd?: boolean }): string {
  const [a, b] = [gapParts(first), gapParts(second)];
  const hasStart = isStart && a.lines === '';
  const hasEnd = isEnd && b.lines === '';
  if (hasStart && hasEnd) return '';
  const [left, right] = [a.lines === '' ? first : a.tail, b.lines === '' ? second : b.lead];
  const middle = hasStart ? left : hasEnd ? right : strongerGap(left, right);
  return `${a.lines === '' ? '' : a.lead + a.lines}${middle}${b.lines === '' ? '' : b.lines + b.tail}`;
}

const LINE_SIGN = /^[#>]$/;

/** A "#" or ">" that came to stand at the start of a line goes: with it the line would not be spoken. */
function withoutLineSigns({ tokens, rest }: Written): Written {
  const kept: Token[] = [];
  let gap: string | null = null;
  tokens.forEach((token, index) => {
    const before = gap === null ? token.before : joinedGap(gap, token.before, { isStart: kept.length === 0 });
    const isAtStart = kept.length === 0 || LINE_BREAK.test(before);
    const next = tokens[index + 1];
    const isAlone = next === undefined || LINE_BREAK.test(next.before);
    const goes = LINE_SIGN.test(token.text) && isAtStart && (token.text === '>' || !isAlone);
    if (!goes) kept.push({ ...token, before });
    gap = goes ? before : null;
  });
  return { tokens: kept, rest: gap === null ? rest : joinedGap(gap, rest, { isStart: kept.length === 0, isEnd: true }) };
}

const END_MARK = /[.?!…,;:]["'”’)\]]*$/;
const STARTS_WITH_CAPITAL = /^[^\p{L}\p{N}]*\p{Lu}/u;

/** A new word at the end of a segment gets the mark the script has there, and one at its start the capital. */
function withSentenceMarks(tokens: readonly Token[], { segments }: Script): Token[] {
  return tokens.map((token, index) => {
    if (token.saidWord === null) return token;
    const segment = segments[token.segment] ?? '';
    const isFirst = tokens[index - 1]?.segment !== token.segment;
    const isLast = tokens[index + 1]?.segment !== token.segment;
    const text = isFirst && STARTS_WITH_CAPITAL.test(segment) ? withCapital(token.text) : token.text;
    const mark = isLast && !END_MARK.test(text) ? (END_MARK.exec(segment)?.[0] ?? '') : '';
    return { ...token, text: text + mark };
  });
}

/** Only where the capital is the same letter: "ß" has none. */
const withCapital = (text: string): string =>
  text.replace(/^([^\p{L}\p{N}]*)(\p{Ll})/u, (all, marks: string, letter: string) => (letter.toUpperCase().toLowerCase() === letter ? marks + letter.toUpperCase() : all));

/** Side by side two numbers would be read as one: a comma goes between those that were said apart. */
function withNumbersApart(tokens: readonly Token[], spoken: readonly WordUnit[]): Token[] {
  const firstUnit = new Map<number, WordUnit>();
  const lastUnit = new Map<number, WordUnit>();
  for (const unit of spoken) {
    for (const word of wordsBetween([unit])) {
      if (!firstUnit.has(word)) firstUnit.set(word, unit);
      lastUnit.set(word, unit);
    }
  }
  const saidBy = ({ saidWord, block }: Token): readonly number[] => (saidWord === null ? block.said : [saidWord]);
  const isOneNumber = (a: Token, b: Token): boolean => {
    if (a.saidWord === null && a.block === b.block) return true;
    const words = saidBy(a);
    return lastUnit.get(words[words.length - 1]) === firstUnit.get(saidBy(b)[0]);
  };
  const units = wordUnits(tokens.map(({ text }) => text), (word) => LINE_BREAK.test(tokens[word + 1]?.before ?? ''));
  const apart = new Set(
    units.flatMap((unit) => {
      const places = wordsBetween([unit]).filter((place) => saidBy(tokens[place]).length > 0);
      return places.filter((place, index) => index + 1 < places.length && !isOneNumber(tokens[place], tokens[places[index + 1]]));
    }),
  );
  return tokens.map((token, index) => (apart.has(index) ? { ...token, text: `${token.text},` } : token));
}
