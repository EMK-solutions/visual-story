import { RAISE, raiseHeight, raisedOn } from '../maps/raise';
import { mapsUnder } from '../maps/stack';
import { TILT } from '../maps/tilt';
import type { ElementState } from '../types';
import { fullStates, requireStill, type StoryDraft } from './builder';
import type { HighlightStep } from './highlight';
import type { MapLook } from './map-look';
import { mapsShown } from './map-return';

/**
 * Countries rise out of a tilted map, or go down, in a `highlight`. `even` lifts them to the
 * height of their map, the same for all: it says nothing but "this one".
 */
export type RaiseChoice = 'even' | 'none';

interface Raising {
  mapId: string;
  /** Regions the step names. */
  named: readonly string[];
}

type Step = Pick<HighlightStep, 'on' | 'raise'>;

/** The new heights of regions. Those that it does not have stay as high as they are. */
export function raiseLooks(draft: StoryDraft, step: Step, { mapId, named }: Raising): Record<string, MapLook> {
  if (step.raise === undefined) return {};
  assertCountries(step, { mapId, named });
  if (step.raise === 'none') return Object.fromEntries(named.map((id) => [id, { raise: 0 }]));
  assertCanRise(draft, mapId, named);
  const raise = raiseHeight(draft.elements, mapId);
  const states = fullStates(draft);
  const next = { ...states, ...Object.fromEntries(named.map((id) => [id, { ...(states[id] as ElementState), raise }])) };
  const count = raisedOn(draft.elements, next, mapId).length;
  if (count > RAISE.countries) throw new Error(`"highlight": ${count} countries would stand raised, and more than ${RAISE.countries} are too much to read; let some down with "raise": "none"`);
  return Object.fromEntries(named.map((id) => [id, { raise }]));
}

function assertCountries({ on }: Step, { mapId, named }: Raising): void {
  if (on.includes(mapId)) throw new Error(`"highlight": "raise" is for countries, and "${mapId}" is a map; name its regions`);
  const marker = on.find((id) => !named.includes(id));
  if (marker !== undefined) throw new Error(`"highlight": "raise" is for countries, and "${marker}" is a marker, which stands on its country`);
}

function assertCanRise(draft: StoryDraft, mapId: string, named: readonly string[]): void {
  const states = fullStates(draft);
  const tilt = states[mapId]?.tilt ?? 0;
  if (tilt < TILT.leastToRaise) throw new Error(`"highlight": countries rise only out of a map that is tipped back by ${TILT.leastToRaise} degrees or more, and "${mapId}" ${tilt === 0 ? 'lies flat' : `is tipped back by ${tilt}`}; tilt the map first`);
  const over = mapOver(draft, mapId);
  if (over !== undefined) throw new Error(`"highlight": "raise" would lift a country of "${mapId}" under the map "${over}", which lies on it; go back first, or raise regions of "${over}"`);
  const off = named.find((id) => states[id]?.detached === true);
  if (off !== undefined) throw new Error(`"highlight": "${off}" stands off its map; only a country in its place can rise`);
}

/** The map on screen that lies on this one, so that nothing can rise out of it. */
export const mapOver = (draft: StoryDraft, mapId: string): string | undefined =>
  mapsShown(draft.elements, requireStill(draft, 'raise').states).find((id) => mapsUnder(draft.elements, id).includes(mapId));
