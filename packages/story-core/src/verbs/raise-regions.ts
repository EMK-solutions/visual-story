import type { ContentOf } from '../kinds';
import { RAISE, isRaiseBy, raiseByValue, raiseMeaning, raisedOn } from '../maps/raise';
import { mapsUnder } from '../maps/stack';
import { TILT } from '../maps/tilt';
import type { ColorScale, ElementState } from '../types';
import { fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import type { HighlightStep } from './highlight';
import type { MapLook } from './map-look';
import { mapsShown } from './map-return';

/**
 * Countries rise out of a tilted map, or go down, in a `highlight`. A height must not say
 * something it does not mean, so a whole map has one kind: `even` lifts all to one height, which
 * says nothing but "this one"; `value` to a height in proportion to the number of the country,
 * which then shows with it.
 */
export type RaiseChoice = 'even' | 'value' | 'none';

const VISIBLE = 0.01;

interface Raising {
  mapId: string;
  /** Regions the step names. */
  named: readonly string[];
}

type Step = Pick<HighlightStep, 'on' | 'raise' | 'label' | 'legend' | 'others'>;

/** The new heights of regions. Those that it does not have stay as high as they are. */
export function raiseLooks(draft: StoryDraft, step: Step, { mapId, named }: Raising): Record<string, MapLook> {
  const states = fullStates(draft);
  if (step.raise !== undefined) assertCountries(step, { mapId, named });
  const isLifting = step.raise === 'even' || step.raise === 'value';
  if (isLifting) assertCanRise(draft, mapId, named);
  // Those that step back lose their figures, and without it a height by value has no meaning.
  const back = step.others === 'dim' && raiseMeaning(draft.elements, states, mapId) === 'value' ? raisedOn(draft.elements, states, mapId).filter((id) => !named.includes(id)) : [];
  const heights: Record<string, number> = {
    ...Object.fromEntries(back.map((id) => [id, 0])),
    ...(step.raise === undefined ? {} : Object.fromEntries(named.map((id) => [id, step.raise === 'value' ? heightByValue(draft, step, { mapId, id }) : step.raise === 'even' ? RAISE.even : 0]))),
  };
  const next: Record<string, ElementState> = { ...states, ...Object.fromEntries(Object.entries(heights).map(([id, raise]) => [id, { ...(states[id] as ElementState), raise }])) };
  if (isLifting) assertReadable(draft, next, mapId);
  assertExplained(draft, step, { mapId, next });
  return Object.fromEntries(Object.entries(heights).map(([id, raise]) => [id, { raise }]));
}

function assertCountries({ on }: Step, { mapId, named }: Raising): void {
  if (on.includes(mapId)) throw new Error(`"highlight": "raise" is for countries, and "${mapId}" is a map; name its regions`);
  const marker = on.find((id) => !named.includes(id));
  if (marker !== undefined) throw new Error(`"highlight": "raise" is for countries, and "${marker}" is a marker, which stands on its country`);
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
}

/** The height of one country by its value. Its figure must show, as a large country looks like more than it is. */
function heightByValue(draft: StoryDraft, { label }: Step, { mapId, id }: { mapId: string; id: string }): number {
  const scale = (requireElement(draft, mapId).content as ContentOf<'map'>).scale;
  if (!scale) throw new Error(`"highlight": "raise": "value" needs a map coloured by value, and "${mapId}" has no "scale"; use "even"`);
  const { value, figureId } = requireElement(draft, id).content as ContentOf<'region'>;
  if (value == null) throw new Error(`"highlight": "${id}" has no value, so it has no height by value; leave it out, or use "even"`);
  const height = raised(scale, value, id);
  const shows = figureId !== undefined && !draft.held.has(figureId) && (fullStates(draft)[figureId]?.opacity ?? 0) > VISIBLE;
  if (label !== 'figure' && !shows) throw new Error(`"highlight": a height by value needs its number, and that of "${id}" does not show; add "label": "figure"`);
  return height;
}

function raised(scale: ColorScale, value: number, id: string): number {
  try {
    return raiseByValue(scale, value);
  } catch (error) {
    throw new Error(`"highlight": "${id}" can't rise by value: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Few enough, and all with the same meaning. */
function assertReadable(draft: StoryDraft, next: Readonly<Record<string, ElementState>>, mapId: string): void {
  const count = raisedOn(draft.elements, next, mapId).length;
  if (count > RAISE.countries) throw new Error(`"highlight": ${count} countries would stand raised, and more than ${RAISE.countries} are too much to read; let some down with "raise": "none"`);
  if (raiseMeaning(draft.elements, next, mapId) === 'mixed') throw new Error('"highlight": the raised countries must mean the same, and some would stand as high as all and others by their value; let the others down with "raise": "none", or lift them the same way');
}

/** A legend on screen says what the heights mean, or nothing when they mean nothing. */
function assertExplained(draft: StoryDraft, { raise, legend }: Step, { mapId, next }: { mapId: string; next: Readonly<Record<string, ElementState>> }): void {
  if (raisedOn(draft.elements, next, mapId).length === 0) return;
  for (const { id, content } of draft.elements) {
    if (content.kind !== 'legend' || content.mapId !== mapId || (id !== legend && !isVisible(requireStill(draft, 'highlight'), id))) continue;
    const isByValue = raise === 'value' || !isRaiseBy('even', draft.elements, next, mapId);
    if (isByValue && content.heights === undefined) throw new Error(`"highlight": countries stand as high as their value, and the legend "${id}" does not say so; give it a line such as "heights": "Height: revenue, from 0"`);
    if (!isByValue && content.heights !== undefined && !isRaiseBy('value', draft.elements, next, mapId)) throw new Error(`"highlight": the legend "${id}" says "${content.heights}", and the raised countries are all equally high; use "raise": "value", or a legend without "heights"`);
  }
}
