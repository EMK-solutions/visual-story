import type { SpecItem, SpecStatus } from '../storyboard-spec';
import type { ScriptElement } from './cards';
import { STATUS_WORDS } from './features/status';
import { stateBefore } from './spec-views';

/**
 * The marks of an item: its caption, its status and its number. Each is a part of the
 * element, and holds for the whole story once it shows. An element that shows without
 * one first gets it later: the part then waits, and the picture names it in `inside`.
 * What is said here holds for all three; a mark that is built needs only its line in
 * `MARKS`, and the size of its part in `children.ts`, `spec-content.ts` and `spec-fit.ts`.
 */

/** The marks an element has in one picture. */
export interface Marks {
  caption?: string;
  status?: SpecStatus;
  /** The number on its badge. */
  number?: number;
}

export type MarkKey = keyof Marks;

interface Mark {
  key: MarkKey;
  /** The suffix of the part's id, and the field of a card that names it. */
  part: 'caption' | 'flag' | 'number';
  field: 'captionId' | 'flagId' | 'numberId';
  /** It comes without a say line, also when the item was there before. */
  isQuiet?: true;
}

const MARKS: readonly Mark[] = [
  { key: 'caption', part: 'caption', field: 'captionId' },
  { key: 'status', part: 'flag', field: 'flagId' },
  { key: 'number', part: 'number', field: 'numberId', isQuiet: true },
];

export const markId = (id: string, part: Mark['part']): string => `${id}-${part}`;

/** Ids of the parts an element with these marks has. */
export const markIds = (id: string, marks: Marks): string[] => MARKS.filter(({ key }) => marks[key] !== undefined).map(({ part }) => markId(id, part));

/** What a say line names of a mark: a caption as it is written, a status by the word on its chip. */
export const markText = (key: MarkKey, value: NonNullable<Marks[MarkKey]>): string => (key === 'status' ? STATUS_WORDS[value as SpecStatus] : String(value));

/** The marks alone, without those that are not there. */
export const marksOf = ({ caption, status, number }: Marks): Marks => ({ ...(caption !== undefined ? { caption } : {}), ...(status ? { status } : {}), ...(number !== undefined ? { number } : {}) });

export const hasMarks = (marks: Marks | undefined): boolean => marks !== undefined && Object.keys(marksOf(marks)).length > 0;

/** An item as the fit sees it: its caption, status and number as one picture shows them, the width its status chip shares with its peers, whether its caption takes two lines, and whether the chip stands under the words of a one-row card. */
export type MarkedItem = SpecItem & { flagWidth?: number; captionLines?: 2; number?: number; isFlagUnder?: true };

/** The item as one picture shows it: a caption, status or number it gets in a later one takes no room yet. */
export const itemWith = ({ caption: _caption, status: _status, number: _number, ...item }: MarkedItem, { caption, status, number }: Marks): MarkedItem => ({ ...item, ...marksOf({ caption, status, number }) });

/** One element in one picture, as far as its marks go. */
export interface MarkedMention {
  id: string;
  isNew: boolean;
  /** It was whole in the picture before, and is whole here: what comes now comes by itself. */
  wasWhole: boolean;
  /** It shows its parts here. One that shows as its icon or its label alone does not. */
  isWhole: boolean;
  /** A title gets no mark of its own. */
  isTitle: boolean;
  marks: Marks;
}

/** What a picture does with the parts that some picture shows their element without. */
export interface PictureMarks {
  /** The parts that appear and are told, by element, each with what it says. */
  told: Readonly<Record<string, ReadonlyArray<{ id: string; text: string }>>>;
  /** The parts that appear without a line: a number, and a part that comes back with its element. */
  quiet: Readonly<Record<string, readonly string[]>>;
  /** The parts that still wait after it. */
  waiting: readonly string[];
}

/**
 * When the marks of every element appear. It follows the engine: a part that a picture
 * names in `inside` waits from the start, and the way back from a zoom brings back what
 * waited then. `comesFrom`: for every picture, the number of the one it is compared with.
 */
export function pictureMarks(pictures: ReadonlyArray<readonly MarkedMention[]>, comesFrom: readonly number[]): PictureMarks[] {
  const wanted = ({ id, marks }: MarkedMention): Array<Mark & { id: string }> => MARKS.filter(({ key }) => marks[key] !== undefined).map((mark) => ({ ...mark, id: markId(id, mark.part) }));
  const named = pictures.flat().filter(({ isWhole }) => isWhole);
  // A part that shows whenever its element does needs no waiting.
  const late = new Set(named.flatMap((mention) => MARKS.map(({ part }) => markId(mention.id, part)).filter((id) => !wanted(mention).some((each) => each.id === id))));
  const used = [...new Set(named.flatMap(wanted).map(({ id }) => id))].filter((id) => late.has(id));
  const after = new Map<number, ReadonlyMap<string, true>>();
  return pictures.map((mentions, picture) => {
    const shown = new Map(stateBefore(after, comesFrom, picture));
    const told: Record<string, Array<{ id: string; text: string }>> = {};
    const quiet: Record<string, string[]> = {};
    for (const mention of mentions.filter(({ isWhole, isTitle }) => isWhole && !isTitle)) {
      const coming = wanted(mention).filter(({ id }) => late.has(id) && !shown.has(id));
      for (const { id } of coming) shown.set(id, true);
      const isTold = ({ isQuiet }: Mark): boolean => !isQuiet && mention.wasWhole && !mention.isNew;
      const [spoken, silent] = [coming.filter(isTold), coming.filter((mark) => !isTold(mark))];
      if (spoken.length > 0) told[mention.id] = spoken.map(({ id, key }) => ({ id, text: markText(key, mention.marks[key] as NonNullable<Marks[MarkKey]>) }));
      if (silent.length > 0) quiet[mention.id] = silent.map(({ id }) => id);
    }
    after.set(picture, shown);
    return { told, quiet, waiting: used.filter((id) => !shown.has(id)) };
  });
}

/** The script elements without these parts of cards, for a picture that is tried by itself. */
export function withoutMarks(elements: readonly ScriptElement[], absent: ReadonlySet<string>): ScriptElement[] {
  return elements.filter(({ id }) => !absent.has(id)).map((element) => {
    if (element.content.kind !== 'card') return element;
    const gone: ReadonlySet<string> = new Set(MARKS.filter(({ part }) => absent.has(markId(element.id, part))).flatMap(({ part, field }) => [part, field]));
    return gone.size === 0 ? element : ({ ...element, content: Object.fromEntries(Object.entries(element.content).filter(([key]) => !gone.has(key))) } as ScriptElement);
  });
}
