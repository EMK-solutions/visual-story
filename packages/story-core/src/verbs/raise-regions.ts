import { RAISE, raisedOn } from '../maps/raise';
import { mapsUnder } from '../maps/stack';
import { TILT } from '../maps/tilt';
import { fullStates, requireStill, type StoryDraft } from './builder';
import type { HighlightStep } from './highlight';
import type { MapLook } from './map-look';
import { mapsShown } from './map-return';

/**
 * Countries rise out of a tilted map, or go down, in a `highlight`: `even` lifts all to one
 * height, which says nothing but "this one".
 */
export type RaiseChoice = 'even' | 'none';

interface Raising {
  mapId: string;
  /** Regions the step names. */
  named: readonly string[];
}

/** The new heights of the named regions. Nothing when the step asks for none: they stay as they are. */
export function raiseLooks(draft: StoryDraft, step: Pick<HighlightStep, 'on' | 'raise'>, { mapId, named }: Raising): Record<string, MapLook> {
  if (step.raise === undefined) return {};
  const other = step.on.find((id) => !named.includes(id));
  if (other !== undefined || step.on.includes(mapId)) throw new Error(`"highlight": "raise" is for countries, and "${other ?? mapId}" is a ${other === undefined || other === mapId ? 'map; name its regions' : 'marker, which stands on its country'}`);
  if (step.raise === 'none') return Object.fromEntries(named.map((id) => [id, { raise: 0 }]));
  assertCanRise(draft, mapId, named);
  return Object.fromEntries(named.map((id) => [id, { raise: RAISE.even }]));
}

function assertCanRise(draft: StoryDraft, mapId: string, named: readonly string[]): void {
  const { states: shown } = requireStill(draft, 'highlight');
  const states = fullStates(draft);
  const tilt = states[mapId]?.tilt ?? 0;
  if (tilt < TILT.leastToRaise) throw new Error(`"highlight": countries rise only out of a map that is tipped back by ${TILT.leastToRaise} degrees or more, and "${mapId}" ${tilt === 0 ? 'lies flat' : `is tipped back by ${tilt}`}; tilt the map first`);
  const over = mapsShown(draft.elements, shown).find((id) => mapsUnder(draft.elements, id).includes(mapId));
  if (over !== undefined) throw new Error(`"highlight": "raise" would lift a country of "${mapId}" under the map "${over}", which lies on it; go back first, or raise regions of "${over}"`);
  const off = named.find((id) => states[id]?.detached === true);
  if (off !== undefined) throw new Error(`"highlight": "${off}" stands off its map; only a country in its place can rise`);
  const raised = new Set([...raisedOn(draft.elements, states, mapId), ...named]);
  if (raised.size > RAISE.countries) throw new Error(`"highlight": ${raised.size} countries would stand raised, and more than ${RAISE.countries} are too much to read; let some down with "raise": "none"`);
}
