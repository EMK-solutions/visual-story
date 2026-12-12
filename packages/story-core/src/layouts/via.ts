import { formatLabel } from '../spec-items';
import type { SpecVia } from '../storyboard-spec';

/**
 * The `via` registry: how the camera gets from one key snapshot to the next. One
 * rule holds for all of them: what is listed and on screen stays, what is not
 * listed leaves, and what is listed and not on screen is new.
 */
export interface SpecViaEntry {
  name: 'in place' | 'zoom into' | 'move on' | 'back';
  /** What the audience sees, in one sentence. */
  picture: string;
  /** Words of a brief that ask for it. */
  briefWords: readonly string[];
  /** The field as it stands in the spec text. */
  example?: string;
}

/** The `via` a draft may name, as one word. */
export const VIA_KEYS = ['in-place', 'zoom-into', 'move-on', 'back'] as const;
export type ViaKey = (typeof VIA_KEYS)[number];

export const SPEC_VIAS: readonly SpecViaEntry[] = [
  {
    name: 'in place',
    picture: 'The camera stays; the elements change around.',
    briefWords: ['then', 'now', 'turns into'],
  },
  {
    name: 'zoom into',
    picture: 'The camera moves close to one element on screen, and the rest leaves.',
    briefWords: ['zoom into', 'zoom in on', 'look inside', 'closer look', 'dive into'],
    example: 'via: zoom into Sales',
  },
  {
    name: 'move on',
    picture: 'The camera moves to empty space; the old picture stays behind.',
    briefWords: ['move on', 'next topic', 'a new space', 'leave that behind'],
    example: 'via: move on',
  },
  {
    name: 'back',
    picture: 'The camera returns to the picture before the last zoom or move on.',
    briefWords: ['zoom out', 'go back', 'back to the overview', 'return to'],
    example: 'via: back',
  },
];

/** The text form of a `via`: `zoom into Sales`, `move on`, `back`, or `in place`. */
export function viaName(via?: SpecVia): string {
  switch (via?.move) {
    case 'zoom':
      return `zoom into ${formatLabel(via.into)}`;
    case 'move-on':
      return 'move on';
    case 'back':
      return 'back';
    case undefined:
      return 'in place';
  }
}
