/** The number that a unit's key says, so that "twenty twenty six" and "2026" can be seen to be the same. */

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const GROUPS: ReadonlyMap<string, number> = new Map([
  ['thousand', 1e3],
  ['million', 1e6],
  ['billion', 1e9],
]);

/**
 * Null when the words make no number. Numbers said side by side are read as digits
 * in a row, as years are: "nineteen ninety nine" is 1999.
 */
export function numberValue(key: string): number | null {
  const words = key.split(' ').filter((word) => word !== '');
  if (words.length === 0) return null;
  let total = 0;
  let group: number[] = [];
  let decimals: string | null = null;
  const groupValue = (): number => Number(`${group.join('') || '0'}${decimals === null ? '' : `.${decimals}`}`);
  for (const [index, word] of words.entries()) {
    const multiplier = GROUPS.get(word);
    if (multiplier !== undefined || word === 'hundred') {
      const said = group.length === 0 ? 1 : groupValue();
      if (multiplier !== undefined) total += said * multiplier;
      group = multiplier === undefined ? [said * 100] : [];
      decimals = null;
    } else if (word === 'point') {
      decimals = '';
    } else {
      const value = smallNumber(word);
      if (value === null) return null;
      if (decimals !== null) decimals += String(value);
      else group = joined(group, value, words[index - 1]);
    }
  }
  return total + groupValue();
}

function smallNumber(word: string): number | null {
  if (/^\d/.test(word)) return Number(word);
  const ones = ONES.indexOf(word);
  if (ones >= 0) return ones;
  const tens = TENS.indexOf(word);
  return tens >= 0 ? (tens + 2) * 10 : null;
}

/** "twenty" and "six" are 26, "two hundred" and "six" 206; "twenty" and "twenty" stay side by side. */
function joined(group: readonly number[], value: number, previous: string | undefined): number[] {
  const last = group.at(-1);
  const isAdded = last !== undefined && previous !== undefined && ((TENS.includes(previous) && value > 0 && value < 10) || (previous === 'hundred' && value < 100));
  return isAdded ? [...group.slice(0, -1), last + value] : [...group, value];
}
