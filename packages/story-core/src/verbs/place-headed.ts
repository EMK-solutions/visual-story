import type { Box, Size } from './arrange';
import type { PlacedBody } from './geometry/types';
import type { GeometryContext } from './place-tracks';
import type { PlaceBody } from './place-types';

/** Columns with a heading each, or the rows of a grid (`headers`). Not built yet. */

const refuse = (): never => {
  throw new Error('"place": "headers" arrives in KL4');
};

/** The boxes of the headers and the items. `body.headers` is set. */
export function placeHeaded(_body: PlaceBody, _area: Box, _context: GeometryContext): PlacedBody {
  return refuse();
}

/** The room of every item beside the headers. */
export function headedCells(_body: PlaceBody, _area: Size, _unit: number): Record<string, Size> {
  return refuse();
}
