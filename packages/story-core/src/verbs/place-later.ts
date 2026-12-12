import type { LaterPhase } from '../layouts/types';
import type { GeometryLayout, PlaceLayout, PlaceStep } from './place-types';

/**
 * Words of the `place` step that are typed and validated, and not built yet. Whoever
 * builds one deletes its line here; the file goes with the last of them.
 */

const LATER_LAYOUTS: Readonly<Record<GeometryLayout, LaterPhase>> = { sequence: 'KL4', timeline: 'KL5', tree: 'KL5', compare: 'KL5', sides: 'KL5', cycle: 'KL5' };

const LATER_FIELDS: ReadonlyArray<{ name: string; arrivesIn: LaterPhase; valueIn: (step: PlaceStep) => unknown }> = [
  { name: 'headers', arrivesIn: 'KL4', valueIn: ({ picture }) => picture.body?.headers },
  { name: 'direction', arrivesIn: 'KL4', valueIn: ({ picture }) => picture.body?.direction },
  { name: 'divider', arrivesIn: 'KL5', valueIn: ({ picture }) => picture.body?.divider },
  { name: 'dimmed', arrivesIn: 'KL4', valueIn: ({ picture }) => picture.dimmed },
  { name: 'quiet', arrivesIn: 'KL4', valueIn: ({ picture }) => picture.quiet },
  { name: 'counting', arrivesIn: 'KL4', valueIn: ({ counting }) => counting },
];

/** A layout the tracks and the ring draw. The others get a geometry file of their own. */
export type BuiltLayout = Exclude<PlaceLayout, GeometryLayout>;

/** The layout, or a plain error when it is not built yet. */
export function builtLayout(layout: PlaceLayout): BuiltLayout {
  if (layout in LATER_LAYOUTS) throw new Error(`"place": the layout "${layout}" arrives in ${LATER_LAYOUTS[layout as GeometryLayout]}`);
  return layout as BuiltLayout;
}

/** Throws when the step uses a field that is not built yet, so it is never passed over in silence. */
export function assertBuiltFields(step: PlaceStep): void {
  const used = LATER_FIELDS.find(({ valueIn }) => valueIn(step) !== undefined);
  if (used) throw new Error(`"place": "${used.name}" arrives in ${used.arrivesIn}`);
}
