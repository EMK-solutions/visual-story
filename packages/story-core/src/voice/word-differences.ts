/** Counts how far the spoken words are from the script, for a hint beside a recording. */
import { NUMBER_PAUSE_SECONDS, isSameWord } from './align';
import type { SpokenWord } from './transcript';
import { isFiller, lineWords, wordUnits, type WordUnit } from './word-units';

const EPSILON = 1e-9;

/** How many words must be changed, added or left out to get from the script to what was said. */
export function wordDifferences(lines: readonly string[], said: readonly SpokenWord[]): number {
  const script = lines.flatMap((line) => withoutFillers(wordUnits(lineWords(line))));
  const spoken = spokenUnits(said);
  return changeTable(script, spoken)[script.length][spoken.length];
}

/** What was said, ready to be compared: a pause ends a number, and sounds of thinking are left out. */
export function spokenUnits(said: readonly SpokenWord[]): WordUnit[] {
  const isPauseAfter = (word: number): boolean =>
    word + 1 < said.length && said[word + 1].startSeconds - said[word].endSeconds > NUMBER_PAUSE_SECONDS + EPSILON;
  return withoutFillers(wordUnits(said.map(({ text }) => text), isPauseAfter));
}

export const withoutFillers = (units: readonly WordUnit[]): WordUnit[] => units.filter(({ key }) => !isFiller(key));

/**
 * For a script unit: is it the same word as the spoken unit at each position? Comparing two words is slow and texts repeat
 * their words, so each pair of keys is compared once. The key also says whether a unit is a number.
 */
function sameWords(said: readonly WordUnit[]): (unit: WordUnit) => readonly boolean[] {
  const distinct = [...new Map(said.map((other) => [other.key, other])).values()];
  const rows = new Map<string, readonly boolean[]>();
  return (unit) => {
    const known = rows.get(unit.key);
    if (known) return known;
    const same = new Set(distinct.filter((other) => isSameWord(unit, other)).map(({ key }) => key));
    const row = said.map(({ key }) => same.has(key));
    rows.set(unit.key, row);
    return row;
  };
}

/** Row `i`, column `j`: how many changes lead from the first `i` units of the script to the first `j` that were said. */
export function changeTable(script: readonly WordUnit[], said: readonly WordUnit[]): Uint32Array[] {
  const sameAs = sameWords(said);
  const table = [Uint32Array.from({ length: said.length + 1 }, (_, count) => count)];
  script.forEach((unit, index) => {
    const last = table[index];
    const row = new Uint32Array(said.length + 1);
    row[0] = index + 1;
    sameAs(unit).forEach((isSame, j) => {
      row[j + 1] = Math.min(last[j] + (isSame ? 0 : 1), last[j + 1] + 1, row[j] + 1);
    });
    table.push(row);
  });
  return table;
}
