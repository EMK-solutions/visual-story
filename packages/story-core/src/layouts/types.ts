import type { SpecKeySnapshot, SpecLayout, SpecLook, SpecReveal, SpecSize } from '../storyboard-spec';
import type { CastPicture } from '../verbs/spec-cast';

/**
 * What the layout registry holds per layout. Apart from `catalogue.ts`, so that an
 * entry in a file of its own needs nothing from the registry that lists it.
 */

/** A phase that brings a word the spec can write already. */
export type LaterPhase = 'KL4' | 'KL5';

export type SpecFieldKey = Exclude<keyof SpecKeySnapshot, 'name' | 'via' | 'layout' | 'pattern'>;

/** The columns or the rows of a layout that `widths` or `heights` speak of. */
export interface Tracks {
  /** What a message calls one of them. */
  word: string;
  /** Their names, when each has one. */
  names?: readonly string[];
  count: number;
}

export interface SpecLayoutEntry {
  name: SpecLayout;
  /**
   * The layout is not built yet: a key snapshot that names it gets `"tree" arrives in KL5`
   * as its only issue. Whoever builds the layout deletes this line in the entry's own file.
   */
  arrivesIn?: LaterPhase;
  /** What the audience sees, in one sentence. */
  picture: string;
  /** Words of a brief that ask for this layout. No word belongs to two layouts. */
  briefWords: readonly string[];
  /** When another layout is the better choice. */
  insteadUse?: string;
  /** The fields it acts on; any other field does nothing in it. */
  reads: readonly SpecFieldKey[];
  needsMain: boolean;
  /** What a message calls `main`, like `the element at the top`. */
  mainWord?: string;
  /** How many body items it takes. Without `max`, the room on the frame decides. */
  items: { min: number; max?: number };
  /** `mainLook` is for a main that enters; one already on screen keeps its look. */
  defaults: { size?: SpecSize; reveal?: SpecReveal; lines?: boolean; mainLook?: SpecLook };
  /** The look of items that enter when none is asked for. Omitted or undefined: `icon-label`. */
  itemLook?(snapshot: SpecKeySnapshot): SpecLook | undefined;
  /** With this many items, from and to, the default size is `large`: they fill the room. */
  largeFor?: readonly [from: number, to: number];
  /** The items stand one under another, each as a line of a list. */
  isList?: boolean;
  /** The items fill cells of their own, so cards get the shape of their cell. Only for a layout whose cells `cellSizes` knows: not while `arrivesIn` is there. */
  isTiled?: boolean;
  /** What `widths` (columns) and `heights` (rows) count. Omitted: the checker's own rule for the layout, or none. */
  tracks?(snapshot: SpecKeySnapshot): { columns?: Tracks; rows?: Tracks };
  /** Rules of this layout alone, checked after the general ones. A message says what to do, in the words of the spec, without the number of the key snapshot. */
  check?(picture: CastPicture): string[];
  /** The user's words → key snapshots in spec text (`### Key snapshot: …` and its fields). */
  examples: ReadonlyArray<{ brief: string; spec: string }>;
}

/** What every layout reads. */
export const SHARED_FIELDS: readonly SpecFieldKey[] = ['title', 'titleLayout', 'others', 'look', 'size', 'bigger', 'reveal', 'say'];
