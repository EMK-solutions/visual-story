import type { Size } from './arrange';
import type { ScriptElement } from './cards';
import type { PlaceForm } from './place-types';
import type { CastLook, DrawnElement, LookUse } from './spec-content';
import type { FitRole, Fitted } from './spec-fit';
import { LIST } from './spec-list';
import type { MarkedItem } from './spec-marks';
import { STAT } from './spec-stat';
import { STOP } from './spec-stop';

/**
 * Elements of a storyboard that are neither text, icon, box nor plain card: a number,
 * a stop of a timeline, a point with smaller points under it. `contentFor` asks them
 * first. Each is one const in a file of its own. Until it is built its `handles` says
 * no to everything, and nothing else of it is called.
 *
 * Such a file takes only types from `spec-content.ts`, `spec-fit.ts` and this one, as
 * they import it: a value from there would be a cycle.
 */

export interface SpecialContent {
  kind: 'stat' | 'stop' | 'list';
  /** What a message calls it: `"Q1" is a stop of a timeline in 1.1 and can't become icon-label …`. */
  name: string;
  /** Suffixes of the ids its parts get, such as `dot` for `q1-dot`, besides `icon`, `title`, and the caption, flag and number of an item that has them. */
  parts?: readonly string[];
  /** Whether an element with these uses is one. A look asks for it (`stat`, `list`), or the layout of a body item (`use.layout === 'timeline'`). */
  handles(uses: readonly LookUse[]): boolean;
  /** Asked when it handles them: no one element can show in all of them. */
  conflicts(uses: readonly LookUse[]): boolean;
  /** The form that shows it in a look. Omitted: always `whole`. */
  formOf?(look: CastLook): PlaceForm;
  /**
   * Its natural shape in one picture: `role.spots` holds that picture alone, so a later
   * one can't change it. `cell`: its room there, in a layout whose entry has `isTiled`.
   * A shape that differs from picture to picture goes to the engine in `shapes`.
   * Without any spot (alone in the view of a zoom) it is asked once, with none.
   */
  fit(role: FitRole, cell: Size | undefined): Fitted;
  /**
   * The shape it shares over the whole story with those it ever stands beside in cells of one
   * size. `items`: theirs and its own. `room`: the narrowest of those cells. What `fit` says goes before it.
   */
  shared?(items: readonly MarkedItem[], room: number | undefined): Fitted;
  /** The script elements that draw it: itself first, then its parts. */
  elements(drawn: DrawnElement): ScriptElement[];
  /** What the audience sees, as one text: two pictures of it are the same only when this is. */
  drawnAs(form: PlaceForm): string;
}

export const SPECIAL_CONTENT: readonly SpecialContent[] = [STAT, STOP, LIST];

/** The special content these uses ask for, if any. */
export const specialFor = (uses: readonly LookUse[]): SpecialContent | undefined => SPECIAL_CONTENT.find((content) => content.handles(uses));

/** The shape of special content: what there is to say about it, its entry says. */
export interface SpecialShape {
  kind: SpecialContent['kind'];
}

/** The special content of a shape, or undefined for the shapes `spec-content.ts` draws itself. */
export const specialOf = (shape: { kind: string }): SpecialContent | undefined => SPECIAL_CONTENT.find(({ kind }) => kind === shape.kind);

export const isSpecial = <Shape extends { kind: string }>(shape: Shape | SpecialShape): shape is SpecialShape => specialOf(shape) !== undefined;
