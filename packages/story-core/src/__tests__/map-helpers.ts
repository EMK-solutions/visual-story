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

const CITIES = ['zurich', 'frankfurt-am-main', 'madrid', 'brussels', 'antwerp'] as const;
/** The element ids of `OFFICES`, in their order. */
export const OFFICE_IDS: string[] = CITIES.map((city) => `europe-${city}`);

/** The five offices on a map, waiting in still 0, then the steps. */
export function officeStory(steps: readonly VerbStep[], regions: Array<string | InlineMapRegion> = [], markers: InlineMapMarker[] = OFFICES): Compiled {
  return compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions, markers } }], steps, { show: ['europe'], line: 'This is where we work.' });
}

export const mark = (markers: string | string[], rest: Partial<Extract<VerbStep, { verb: 'mark' }>> = {}): VerbStep => ({ verb: 'mark', markers: [markers].flat(), line: 'Our offices.', ...rest });

export const light = (on: string | string[], rest: Partial<Extract<VerbStep, { verb: 'highlight' }>> = {}): VerbStep => ({ verb: 'highlight', on: [on].flat(), line: 'A line.', ...rest });

/** The `highlight` of each region on one still, by the end of its id: `{ fr: 1, de: 0 }`. */
export function litOn({ snapshots, project }: { snapshots: Compiled['snapshots']; project: Project }, index: number): Record<string, number | undefined> {
  const states: Record<string, ElementState> = snapshots.at(index)?.states ?? {};
  return Object.fromEntries(project.story.elements.filter(({ content }) => content.kind === 'map-region').map(({ id }) => [id.slice(-2), states[id]?.highlight]));
}

/** The capitals of the 13 countries of `western-europe`: longitude, latitude. */
export const CAPITALS: ReadonlyArray<readonly [number, number]> = [
  [-9.14, 38.72], [-3.7, 40.42], [2.35, 48.86], [-6.26, 53.35], [-0.13, 51.51], [4.35, 50.85], [4.9, 52.37],
  [6.13, 49.61], [13.4, 52.52], [7.45, 46.95], [16.37, 48.21], [12.5, 41.9], [12.57, 55.68],
];
