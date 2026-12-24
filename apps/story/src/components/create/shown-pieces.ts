import type { WordPiece } from '@visual-flow/story-core';

/** A stretch of the comparison as it is shown: in both, only in the script, or only in the recording. */
export interface ShownPiece {
  kind: 'same' | 'script' | 'recording';
  /** The white space before it. */
  before: string;
  text: string;
}

type Words = Pick<ShownPiece, 'kind'> & { words: string };

const wordsOf = ({ isSame, script, said }: WordPiece): Words[] =>
  isSame
    ? [{ kind: 'same', words: script }]
    : [
        { kind: 'script', words: script },
        { kind: 'recording', words: said },
      ];

function shownPiece({ kind, words }: Words, isFirst: boolean): ShownPiece {
  const text = words.trimStart();
  const before = words.slice(0, words.length - text.length);
  return { kind, before: before === '' && !isFirst ? ' ' : before, text };
}

/** What differs: first the words of the script, then what was said instead. Pure. */
export const shownPieces = (pieces: readonly WordPiece[]): ShownPiece[] =>
  pieces
    .flatMap(wordsOf)
    .filter(({ words }) => words !== '')
    .map((piece, index) => shownPiece(piece, index === 0));
