/** Counts how far the spoken words are from the script, for a hint beside a recording. */
import { NUMBER_PAUSE_SECONDS, isSameWord } from './align';
import type { SpokenWord } from './transcript';
import { isFiller, lineWords, wordUnits, type WordUnit } from './word-units';

const EPSILON = 1e-9;

/** How many words must be changed, added or left out to get from the script to what was said. */
export function wordDifferences(lines: readonly string[], said: readonly SpokenWord[]): number {
  const script = lines.flatMap((line) => withoutFillers(wordUnits(lineWords(line))));
  const isPauseAfter = (word: number): boolean =>
    word + 1 < said.length && said[word + 1].startSeconds - said[word].endSeconds > NUMBER_PAUSE_SECONDS + EPSILON;
  return editDistance(script, withoutFillers(wordUnits(said.map(({ text }) => text), isPauseAfter)));
}

const withoutFillers = (units: readonly WordUnit[]): WordUnit[] => units.filter(({ key }) => !isFiller(key));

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

function editDistance(script: readonly WordUnit[], said: readonly WordUnit[]): number {
  const sameAs = sameWords(said);
  let last = Array.from({ length: said.length + 1 }, (_, count) => count);
  script.forEach((unit, index) => {
    const row = [index + 1];
    sameAs(unit).forEach((isSame, j) => {
      const changed = last[j] + (isSame ? 0 : 1);
      row.push(Math.min(changed, last[j + 1] + 1, row[j] + 1));
    });
    last = row;
  });
  return last[said.length];
}
