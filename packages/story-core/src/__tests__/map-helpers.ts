import { getDataSet } from '../index';
import type { ElementState, Project } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { InlineMapMarker, InlineMapRegion } from '../verbs/map-elements';
import type { VerbStep } from '../verbs/script';
import { compile, type Compiled } from './place-helpers';

export const europe = (regions: Array<string | InlineMapRegion>, id = 'europe'): ScriptElement => ({ id, content: { kind: 'map', map: 'western-europe', regions } });

/** The five offices of the data set `offices`, in its order. Zurich has a figure. */
export const OFFICES: InlineMapMarker[] = getDataSet('offices')!.rows.map(({ city, longitude, latitude }) => ({
  name: String(city),
  lon: Number(longitude),
  lat: Number(latitude),
  ...(city === 'Zurich' ? { figure: '180 people' } : {}),
}));

/** France, Germany (with a figure) and Spain on a map, then the steps. Still 0 is the quiet map. */
export function mapStory(steps: readonly VerbStep[], regions: Array<string | InlineMapRegion> = ['FR', { code: 'DE', figure: '412' }, 'ES'], more: readonly ScriptElement[] = []): Compiled {
  return compile([europe(regions), ...more], steps, { show: ['europe'], line: 'Here is Europe.' });
}

export const light = (on: string | string[], rest: Partial<Extract<VerbStep, { verb: 'highlight' }>> = {}): VerbStep => ({ verb: 'highlight', on: [on].flat(), line: 'A line.', ...rest });

/** The `highlight` of each region on one still, by the end of its id: `{ fr: 1, de: 0 }`. */
export function litOn({ snapshots, project }: { snapshots: Compiled['snapshots']; project: Project }, index: number): Record<string, number | undefined> {
  const states: Record<string, ElementState> = snapshots.at(index)?.states ?? {};
  return Object.fromEntries(project.story.elements.filter(({ content }) => content.kind === 'region').map(({ id }) => [id.slice(-2), states[id]?.highlight]));
}
