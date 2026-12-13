/** Which word of a line names which item of the picture, and when it is said. */
import { elementTitle } from '../verbs/element-parts';
import type { Element, VoiceWord } from '../types';
import { lineWords, wordUnits, type WordUnit } from './word-units';

/** Words that say nothing about an item. */
const SMALL_WORDS: ReadonlySet<string> = new Set('a an the and or of to in on for with by at from as is are your our'.split(' '));
/** A word may be a plural of another one from this length on. */
const LEAST_LETTERS = 3;
/** One word of a longer name stands for the whole name only when it is longer than this. */
const SHORT_WORD_LETTERS = 3;

interface Named {
  id: string;
  /** The words of each of its names, in the order they are tried. */
  names: WordUnit[][];
}

/** Element id → when its name is said. Items that the line does not name, or whose name was not heard, are left out. */
export function namedItems(elements: readonly Element[], items: readonly Element[], line: string, words: readonly VoiceWord[]): Map<string, number> {
  const spoken = comparable(line);
  const taken = new Set<WordUnit>();
  const found = new Map<string, readonly WordUnit[]>();
  const take = (id: string, units: readonly WordUnit[]): void => {
    if (units.length === 0) return;
    units.forEach((unit) => taken.add(unit));
    found.set(id, units);
  };

  const named = items.map((item): Named => ({ id: item.id, names: namesOf(elements, item).map(comparable).filter((name) => name.length > 0) }));
  const longest = ({ names }: Named): number => Math.max(0, ...names.map((name) => name.length));
  for (const { id, names } of [...named].sort((a, b) => longest(b) - longest(a))) {
    take(id, firstOf(names, (name) => placeOf(name, spoken, taken)));
  }
  for (const item of named.filter(({ id }) => !found.has(id))) {
    const others = named.filter((other) => other !== item).flatMap(({ names }) => names.flat());
    const own = item.names.flat().filter((unit) => !unit.isNumber && unit.key.length > SHORT_WORD_LETTERS && !others.some((other) => isSameWord(unit.key, other.key)));
    take(item.id, firstOf(own, (unit) => placeOf([unit], spoken, taken)));
  }

  const times = new Map<string, number>();
  for (const { id } of items) {
    const heard = (found.get(id) ?? []).flatMap(({ from, to }) => words.filter(({ index }) => index >= from && index <= to));
    if (heard.length > 0) times.set(id, Math.min(...heard.map(({ startSeconds }) => startSeconds)));
  }
  return times;
}

/** What an item is called. An icon has no words, so its id and the name of its picture stand for it. */
function namesOf(elements: readonly Element[], item: Element): string[] {
  const { content, id } = item;
  return content.kind === 'icon' ? [id, content.icon.slice(content.icon.indexOf(':') + 1)] : [elementTitle(elements, item)];
}

const comparable = (text: string): WordUnit[] => wordUnits(lineWords(text)).filter(({ key }) => !SMALL_WORDS.has(key));

/** The first free place in the line where all words of the name stand in a row. Empty when there is none. */
function placeOf(name: readonly WordUnit[], line: readonly WordUnit[], taken: ReadonlySet<WordUnit>): readonly WordUnit[] {
  for (let start = 0; start + name.length <= line.length; start += 1) {
    const place = line.slice(start, start + name.length);
    if (place.every((unit, index) => !taken.has(unit) && isSameWord(unit.key, name[index].key))) return place;
  }
  return [];
}

/** The first answer that is not empty. */
function firstOf<T>(choices: readonly T[], search: (choice: T) => readonly WordUnit[]): readonly WordUnit[] {
  for (const choice of choices) {
    const place = search(choice);
    if (place.length > 0) return place;
  }
  return [];
}

function isSameWord(a: string, b: string): boolean {
  return a === b || isPluralOf(a, b) || isPluralOf(b, a);
}

const isPluralOf = (plural: string, word: string): boolean =>
  word.length >= LEAST_LETTERS && (plural === `${word}s` || plural === `${word}es` || (word.endsWith('y') && plural === `${word.slice(0, -1)}ies`));
