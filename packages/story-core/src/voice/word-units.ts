/**
 * Words made comparable. One word can be several to compare ("it's" is "it is"),
 * and several can be one ("twenty six" is one number), so the story's words and
 * the spoken words both become a list of units before they are matched.
 */
export interface WordUnit {
  key: string;
  isNumber: boolean;
  /** First and last word the unit covers: positions in the list of words, both included. */
  from: number;
  to: number;
  /** Which piece of the word at `from` this is, from 0, of how many pieces. */
  part: number;
  parts: number;
}

interface Piece {
  key: string;
  isNumber: boolean;
  word: number;
}

const FILLERS: ReadonlySet<string> = new Set(['um', 'uh', 'er', 'erm', 'ah', 'hm', 'hmm', 'mm']);

const NUMBER_WORDS: ReadonlySet<string> = new Set(
  (
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen ' +
    'eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion'
  ).split(' '),
);

const DIGITS = /^\d+(?:\.\d+)?$/;

/** Said as one word, meant as two. */
const SPECIAL_FORMS: ReadonlyMap<string, readonly string[]> = new Map([
  ["can't", ['can', 'not']],
  ['cannot', ['can', 'not']],
  ["won't", ['will', 'not']],
  ['gonna', ['going', 'to']],
]);

const ENDINGS: ReadonlyMap<string, string> = new Map([
  ["n't", 'not'],
  ["'re", 'are'],
  ["'ve", 'have'],
  ["'ll", 'will'],
  ["'d", 'would'],
  ["'m", 'am'],
  ["'s", 'is'],
]);

/** The words of a line as captions and `VoiceWord.index` count them: split at white space. */
export function lineWords(text: string): string[] {
  return text.split(/\s+/).filter((word) => word.length > 0);
}

/** A sound of thinking, never a word of the story. */
export function isFiller(key: string): boolean {
  return FILLERS.has(key);
}

/** Do two texts say the same words? Case, punctuation and contractions do not count, also not punctuation between numbers. */
export function hasSameWords(a: string, b: string): boolean {
  const keys = (text: string): string => wordUnits(lineWords(text)).map((unit) => unit.key).join(' ');
  return keys(a) === keys(b);
}

/** A sentence or a part of it ends here, also before a closing quote. */
const MARK_AT_END = /[.?!…,;:]["'”’)\]]*$/;

/**
 * Neighbouring number words become one unit, but never over a mark at the end of
 * a word: "in 2026. Three things" has two numbers. `isPauseAfter` can name more
 * places, by the position of the word before them.
 */
export function wordUnits(words: readonly string[], isPauseAfter: (word: number) => boolean = () => false): WordUnit[] {
  const pieces = words.flatMap((word, index) =>
    comparableKeys(word).map((key): Piece => ({ key, isNumber: DIGITS.test(key) || NUMBER_WORDS.has(key), word: index })),
  );
  return withParts(joinNumbers(pieces, (word) => MARK_AT_END.test(words[word]) || isPauseAfter(word)));
}

function comparableKeys(word: string): string[] {
  return plainText(word)
    .split(/[\s\-‐-―−/]+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .flatMap(withoutContraction)
    .map(lettersAndDigits)
    .filter((key) => key.length > 0);
}

/** Lower case without accents, and signs written as the words they are read as. */
function plainText(word: string): string {
  return word
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/\$(\d+(?:\.\d+)?)/g, '$1 dollars ')
    .replace(/&/g, ' and ')
    .replace(/%/g, ' percent ');
}

function withoutContraction(token: string): string[] {
  const special = SPECIAL_FORMS.get(token);
  if (special) return [...special];
  for (const [ending, meaning] of ENDINGS) {
    if (token.length > ending.length && token.endsWith(ending)) {
      return [...withoutContraction(token.slice(0, -ending.length)), meaning];
    }
  }
  return [token];
}

/** "a.i" is "ai", but the point of a decimal number stays. */
function lettersAndDigits(token: string): string {
  return token.replace(/[^\p{L}\p{N}.]|(?<!\d)\.|\.(?!\d)/gu, '');
}

/** Neighbouring numbers become one unit, also over a "point" between two of them. `isEndAfter`: no unit goes on after this word. */
function joinNumbers(pieces: readonly Piece[], isEndAfter: (word: number) => boolean): Omit<WordUnit, 'part' | 'parts'>[] {
  const units: Omit<WordUnit, 'part' | 'parts'>[] = [];
  const goesOn = (index: number): boolean => {
    for (let word = pieces[index].word; word < (pieces[index + 1]?.word ?? 0); word += 1) if (isEndAfter(word)) return false;
    return index + 1 < pieces.length;
  };
  let start = 0;
  while (start < pieces.length) {
    let end = start;
    while (pieces[start].isNumber) {
      if (pieces[end + 1]?.isNumber && goesOn(end)) end += 1;
      else if (pieces[end + 1]?.key === 'point' && pieces[end + 2]?.isNumber && goesOn(end) && goesOn(end + 1)) end += 2;
      else break;
    }
    const key = pieces.slice(start, end + 1).map((piece) => piece.key).join(' ');
    units.push({ key, isNumber: pieces[start].isNumber, from: pieces[start].word, to: pieces[end].word });
    start = end + 1;
  }
  return units;
}

function withParts(units: readonly Omit<WordUnit, 'part' | 'parts'>[]): WordUnit[] {
  return units.map((unit, index) => {
    let first = index;
    while (first > 0 && units[first - 1].to === unit.from) first -= 1;
    let last = index;
    while (last + 1 < units.length && units[last + 1].from === unit.from) last += 1;
    return { ...unit, part: index - first, parts: last - first + 1 };
  });
}
