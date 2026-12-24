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

function editDistance(script: readonly WordUnit[], said: readonly WordUnit[]): number {
  let last = Array.from({ length: said.length + 1 }, (_, count) => count);
  script.forEach((unit, index) => {
    const row = [index + 1];
    said.forEach((other, j) => {
      const changed = last[j] + (isSameWord(unit, other) ? 0 : 1);
      row.push(Math.min(changed, last[j + 1] + 1, row[j] + 1));
    });
    last = row;
  });
  return last[said.length];
}
