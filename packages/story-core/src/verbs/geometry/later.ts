import type { LaterPhase } from '../../layouts/types';
import type { PlaceLayout } from '../place-types';
import type { LayoutGeometry } from './types';

/** A geometry that is not built yet: it refuses any body. The file that builds one replaces the call. */
export function laterGeometry(layout: PlaceLayout, arrivesIn: LaterPhase): LayoutGeometry {
  const refuse = (): never => {
    throw new Error(`"place": the layout "${layout}" arrives in ${arrivesIn}`);
  };
  return { arrivesIn, reads: [], needsMain: false, words: { in: `a ${layout}`, advice: 'fewer items' }, assert: refuse, place: refuse, cells: refuse };
}
