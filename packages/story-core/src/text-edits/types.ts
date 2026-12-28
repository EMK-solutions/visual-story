import type { TextAlign, ToneRole } from '../types';
import type { LookWeight } from '../text-styles';

/**
 * Edits an author makes by hand on the texts of a kept version (TE, ADR-024): a list of steps laid over the stored
 * project when it is read. The stored project and answer never change, so undo is one step fewer.
 */

/** The words of a content that an author can change, by the field that holds them. */
export const WORD_FIELDS = ['text', 'title', 'label', 'value', 'prefix', 'suffix'] as const;
export type WordField = (typeof WORD_FIELDS)[number];

/** The place of a text as its state holds it: fractions of its panel, or world pixels outside one. */
export interface TextBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The colours words can take: the roles of the theme that mean something. */
export const TEXT_TONES = ['primary', 'accent', 'positive', 'warning', 'negative'] as const satisfies readonly ToneRole[];
export type TextTone = (typeof TEXT_TONES)[number];

/** The two texts of a stat. No other element has them. */
export type StatPart = 'number' | 'label';
/** Which of them a change of the letters is for; omitted: the number. */
export type LetterPart = Extract<StatPart, 'label'>;

export type TextChange =
  | { kind: 'words'; field: WordField; from: string | number; to: string | number }
  /** The size of the letters as seen in the frame; what counts is how they compare. A stat without a `part`: both texts, by its box (steps made before each had a size). */
  | { kind: 'size'; from: number; to: number; part?: StatPart }
  | { kind: 'weight'; to: LookWeight; part?: LetterPart }
  | { kind: 'italic'; to: boolean; part?: LetterPart }
  | { kind: 'align'; to: TextAlign }
  /** Null: the colour it has by itself. */
  | { kind: 'tone'; to: TextTone | null; part?: LetterPart }
  | { kind: 'lines'; to: 1 | 2 }
  | { kind: 'box'; from: TextBox; to: TextBox };
export type TextChangeKind = TextChange['kind'];

export interface TextStep {
  id: string;
  at: string;
  /** The text it was made on. */
  elementId: string;
  /** The key frame it was made on. */
  frameId: string;
  change: TextChange;
  /**
   * On a copy of a template: this copy alone changes, and stays a copy. From then on it keeps what it has of its own when
   * the others change that too. Omitted: every copy changes.
   */
  isOwn?: true;
}

/** Letters are never made smaller or larger than this, as seen. */
export const TEXT_SIZE_RANGE = { min: 8, max: 400 } as const;
/** The longest words of one step. */
export const MAX_STEP_WORDS = 1000;
