import type { GeometryLayout, PlaceLayout } from '../place-types';
import { COMPARE } from './compare';
import { CYCLE } from './cycle';
import { SEQUENCE } from './sequence';
import { SIDES } from './sides';
import { TIMELINE } from './timeline';
import { TREE } from './tree';
import type { LayoutGeometry } from './types';

const GEOMETRIES: Readonly<Record<GeometryLayout, LayoutGeometry>> = { sequence: SEQUENCE, timeline: TIMELINE, tree: TREE, compare: COMPARE, sides: SIDES, cycle: CYCLE };

/** Every layout with a geometry of its own. The others are drawn in `place-layouts.ts`. */
export const LAYOUT_GEOMETRY: Readonly<Partial<Record<PlaceLayout, LayoutGeometry>>> = GEOMETRIES;
