import type { LaterPhase } from '../../layouts/types';
import type { ElementState } from '../../types';
import type { Box, Size } from '../arrange';
import type { GeometryContext, LayoutWords } from '../place-tracks';
import type { PlaceBody } from '../place-types';

/** A line a picture wants, from element to element. An end may also be a part of one, like the dot of a stop. */
export interface PlaceLink {
  from: string;
  to: string;
  arrow: 'end' | 'none';
  /** Omitted: a straight line. */
  route?: 'elbow';
}

/** What tells two lines between the same elements apart. Omitted: a straight arrow. */
export type LinkStyle = Partial<Pick<PlaceLink, 'arrow' | 'route'>>;

export interface PlacedBody {
  /** The box of every element of the body, `main`, headers and divider included. */
  boxes: Record<string, ElementState>;
  links: PlaceLink[];
}

/**
 * A layout in a file of its own, listed in `LAYOUT_GEOMETRY`. Build it from
 * `place-tracks.ts` (`placeTracks`, `trackCells`, `assertReadable`), never from
 * `place-layouts.ts`, which reads this registry.
 */
export interface LayoutGeometry {
  /** Not built yet (`laterGeometry`): every body is refused, before anything else is checked. */
  arrivesIn?: LaterPhase;
  /** The fields of the body it reads, besides `layout`, `size`, `scale`, `inside` and `bigger`. Any other one is an error. */
  reads: readonly (keyof PlaceBody)[];
  needsMain: boolean;
  words: LayoutWords;
  /** Throws when the items do not fit the layout. Fields, `main`, `bigger` and an empty body are checked before. */
  assert?(body: PlaceBody): void;
  /** Boxes inside `area`, in canvas units. With `bigger` it is called once per `context.factor`, largest first, until it does not throw. */
  place(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody;
  /** The room of every item, for the shape of its card. Called for a body of indices, so it may not look anything up. */
  cells(body: PlaceBody, area: Size, unit: number): Record<string, Size>;
  /** Items that may come in the beat of the next one, when there is one line fewer. */
  joinsNext?(body: PlaceBody): string[];
}
