import type { SpecKeySnapshot } from '../storyboard-spec';

/**
 * `others: dim` on elements that are all on screen shows the picture before it again,
 * with what it does not list dimmed. Not built yet (KL4.11): every key snapshot is read
 * as it is written.
 */

/** What the spotlight falls on. */
export interface SpotlightBefore {
  /** The picture before it as the cast read it, so a spotlight itself when that was one. With `via: back`: the one the camera comes back to. Undefined for the first. */
  snapshot: SpecKeySnapshot | undefined;
  /** An element with this label is on screen, by itself or in a box. Upper and lower case count as the same. */
  isOnScreen(label: string): boolean;
}

/**
 * The key snapshot to read in place of the written one, or undefined when that stands
 * for itself. The cast compares the two: body items and `main` of the picture that the
 * written one does not list are its `dimmed`, and it keeps the written one as `written`.
 *
 * `- items: Growth · others: dim` after a row of Hiring, Growth and Pay → that row, with
 * the `say`, `name`, `bigger` and `others` of this one, and without the `via` it had:
 * the camera moves by what the returned key snapshot says.
 */
export const spotlightOf: (snapshot: SpecKeySnapshot, before: SpotlightBefore) => SpecKeySnapshot | undefined = () => undefined;
