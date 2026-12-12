import type { LaterPhase } from '../layouts/types';
import type { PlaceStep } from './place-types';

/**
 * Fields of the `place` step that are typed and validated, and not built yet. Whoever
 * builds one deletes its line here; the file goes with the last of them. A layout that is
 * not built says so in its geometry file, `headers` in `place-headed.ts`.
 */

const LATER_FIELDS: ReadonlyArray<{ name: string; arrivesIn: LaterPhase; valueIn: (step: PlaceStep) => unknown }> = [
  { name: 'dimmed', arrivesIn: 'KL4', valueIn: ({ picture }) => picture.dimmed },
  { name: 'quiet', arrivesIn: 'KL4', valueIn: ({ picture }) => picture.quiet },
  { name: 'counting', arrivesIn: 'KL4', valueIn: ({ counting }) => counting },
];

/** Throws when the step uses a field that is not built yet, so it is never passed over in silence. */
export function assertBuiltFields(step: PlaceStep): void {
  const used = LATER_FIELDS.find(({ valueIn }) => valueIn(step) !== undefined);
  if (used) throw new Error(`"place": "${used.name}" arrives in ${used.arrivesIn}`);
}
