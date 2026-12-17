import { z } from 'zod';
import { MAP_IDS, getMap } from '../maps';
import type { MapRegionFlag } from '../types';
import type { MapIndex, MapRegion } from '../maps/types';
import { lettersBox, regionNameFit } from '../maps/label-size';
import { flagIssue } from '../maps/flags';
import { RAISE } from '../maps/raise';
import { PHOTO_FILE, PHOTO_FILE_ISSUE, PHOTO_WITH_VALUE_ISSUE } from '../maps/photo';
import { resolveScale, type ScaleWish } from '../maps/scale';
import { chooseSides } from '../maps/marker-labels';
import { countryCode, countryMistake } from '../maps/marker-country';
import { isOnMap } from '../maps/projection';
import { NAME_SIZES, TONE_ROLES, type ColorScale, type Element, type MarkerSide, type NameSize, type TextAlign, type ToneRole } from '../types';
import { markerLabel, regionBox, regionLayout } from './map-layout';

/**
 * A map written inline in a script: the map, the regions the story acts on and its markers.
 * Its elements are the map, one region per entry (`<map>-<code in lower case>`), one marker
 * per entry (`<map>-<its id, or its name in lower case>`) and the labels of both,
 * `<region or marker>-name` and `-figure`.
 */

/** Full names, or two-letter names such as `FR`. */
const NAME_FORMS = ['full', 'code'] as const;
export type NameForm = (typeof NAME_FORMS)[number];

export interface InlineMapRegion {
  /** The region's code on the map, such as `CH`. */
  code: string;
  /** Its name in your own words; it wins over `names`. Omitted: its name on the map. */
  name?: string;
  /** Omitted: as the map's `names`. */
  names?: NameForm;
  /** Size of its name and figure. Omitted: as the map's `nameSize`. */
  nameSize?: NameSize;
  /** Shown below the name when a step asks for it. */
  figure?: string;
  /** Its value on the map's colour scale, which gives it its colour when it is highlighted. `null`: no data. */
  value?: number | null;
  /** Its colour when it is highlighted, if it has no value. Omitted: `primary`. */
  tone?: ToneRole;
  /** A picture that fills the country when it is highlighted, such as `alps.jpg`: a file in the player's folder `photos`. Not together with `value`. */
  photo?: string;
  /** It is filled with its flag: `true` from the start on, `close` only in a zoom into it and in a corner. Not together with `photo`, and `true` not with a `value`. */
  flag?: MapRegionFlag;
}

/** A place on the map, such as an office. */
export interface InlineMapMarker {
  /** The words of its label. */
  name: string;
  /** Degrees east. */
  lon: number;
  /** Degrees north. */
  lat: number;
  /** The end of its element id. Omitted: the name in lower case, without accents. */
  id?: string;
  /** Shown under the name when a step asks for it. */
  figure?: string;
  /** With `markerSize: 'value'`: the area of the marker follows it. */
  value?: number;
  /** Omitted: `accent`. */
  tone?: ToneRole;
  /** The side its label stands on. Omitted: where nothing is in its way, if possible on the right. */
  labelAt?: MarkerSide;
  /** Size of its name and figure. Omitted: as the map's `nameSize`. */
  nameSize?: NameSize;
  /** The code of its country, such as `CH`, also of one the map has no region for. A zoom into a country keeps its own markers only. Omitted: the smallest country on the map whose box holds the marker, which can be wrong near a border. */
  country?: string;
}

/** All markers equally large, or as large as their values say. */
const MARKER_SIZES = ['same', 'value'] as const;

export interface InlineMapContent {
  kind: 'map';
  map: string;
  /** The regions the story acts on. A string is a code. All others are part of the backdrop. */
  regions: Array<string | InlineMapRegion>;
  /** Places such as offices. They wait hidden until `mark` shows them. */
  markers?: InlineMapMarker[];
  /** `value`: the area of a marker follows its `value`. Omitted: `same`. */
  markerSize?: (typeof MARKER_SIZES)[number];
  /** How the regions are named. Omitted: `full`. */
  names?: NameForm;
  /** Size of all names and figures, against the one they get by themselves. Omitted: `normal`. */
  nameSize?: NameSize;
  /** How the values become colours. Omitted: four steps with rounded limits in the natural gaps of the data, when a region has a value. */
  scale?: ScaleWish;
  /** How high raised countries stand, 6 to 72 px, the same for all. Omitted: 18. */
  raiseHeight?: number;
}

export interface InlineMapElement {
  id: string;
  content: InlineMapContent;
  /** A map stands on its own. */
  parentId?: undefined;
}

const text = z.string().min(1);
const tone = z.enum(TONE_ROLES as [ToneRole, ...ToneRole[]]).optional();
const nameSize = z.enum(NAME_SIZES).optional();
const inlineScale = z.strictObject({ steps: z.union([z.literal(3), z.literal(4), z.literal(5)], 'must be 3, 4 or 5').optional(), breaks: z.array(z.number()).min(2).max(4).optional(), tone });

const inlineMapContent = z.strictObject({
  kind: z.literal('map'),
  map: text,
  regions: z.array(
    z.union([text, z.strictObject({ code: text, name: text.optional(), names: z.enum(NAME_FORMS).optional(), nameSize, figure: text.optional(), tone, value: z.number().nullable().optional(), photo: z.string().regex(PHOTO_FILE, PHOTO_FILE_ISSUE).optional(), flag: z.union([z.literal(true), z.literal('close')]).optional() })]),
  ),
  markers: z
    .array(
      z.strictObject({
        name: text,
        lon: z.number(),
        lat: z.number(),
        id: text.optional(),
        figure: text.optional(),
        value: z.number().optional(),
        tone,
        labelAt: z.enum(['right', 'left', 'above', 'below']).optional(),
        nameSize,
        country: countryCode.optional(),
      }),
    )
    .optional(),
  markerSize: z.enum(MARKER_SIZES).optional(),
  names: z.enum(NAME_FORMS).optional(),
  nameSize,
  scale: inlineScale.optional(),
  raiseHeight: z.number().min(RAISE.least).max(RAISE.most).optional(),
});

/** Strict like its content, so a mistake is reported and nothing is silently left out. */
export const inlineMapElement = z.strictObject({ id: text, content: inlineMapContent });

export function isInlineMap(element: { id: string; content: { kind: string } }): element is InlineMapElement {
  return element.content.kind === 'map' && 'regions' in element.content;
}

type Mistake = Pick<z.core.$ZodIssue, 'path' | 'message'>;

/**
 * What is wrong with the inline map that holds `path` of a script. An element may have
 * several forms, so the schema alone says that none of them fits, or what is wrong with
 * another form. Undefined for anything else.
 */
export function inlineMapMistakes(script: unknown, path: readonly PropertyKey[]): Mistake[] | undefined {
  const [field, index] = path;
  if (field !== 'elements' || typeof index !== 'number') return undefined;
  const element = z.object({ elements: z.array(z.unknown()) }).safeParse(script).data?.elements[index];
  const isMap = z.object({ content: z.looseObject({ kind: z.literal('map'), regions: z.unknown() }) }).safeParse(element);
  if (!isMap.success || !('regions' in isMap.data.content)) return undefined;
  return inlineMapElement.safeParse(element).error?.issues.flatMap((issue) => withRegionMistake(issue)).map((issue) => ({ message: issue.message, path: ['elements', index, ...issue.path] }));
}

/** A region is a code or an object: the mistake is in the object, when it is one. */
function withRegionMistake(issue: z.core.$ZodIssue): Mistake[] {
  if (issue.code !== 'invalid_union') return [issue];
  const inObject = issue.errors.at(-1) ?? [];
  return inObject.some(({ path }) => path.length > 0) || inObject.some(({ code }) => code === 'unrecognized_keys') ? inObject.map((each) => ({ message: each.message, path: [...issue.path, ...each.path] })) : [issue];
}

/** A map element, its regions and its markers, with their labels. */
export function mapElements({ id, content }: InlineMapElement): Element[] {
  const index = getMap(content.map);
  if (!index) throw new Error(`"${id}": unknown map "${content.map}"; there is ${MAP_IDS.map((each) => `"${each}"`).join(', ')}`);
  const seen = new Set<string>();
  const regions = content.regions.flatMap((entry) => {
    const wanted: InlineMapRegion = typeof entry === 'string' ? { code: entry } : entry;
    const region = index.regions.find(({ code }) => code === wanted.code);
    if (!region) throw new Error(`"${id}": the map "${index.id}" has no region "${wanted.code}"; it has ${index.regions.map(({ code }) => code).join(', ')}`);
    if (seen.has(region.code)) throw new Error(`"${id}": region "${region.code}" is listed twice`);
    // Before the scale, whose own complaint about too few values would hide this one.
    if (wanted.photo !== undefined && wanted.value !== undefined) throw new Error(`"${id}-${region.code.toLowerCase()}": ${PHOTO_WITH_VALUE_ISSUE}`);
    const flagProblem = flagIssue({ ...wanted, region: `${index.id}/${region.code}` });
    if (flagProblem !== undefined) throw new Error(`"${id}-${region.code.toLowerCase()}": ${flagProblem}`);
    seen.add(region.code);
    const isCode = (wanted.names ?? content.names) === 'code';
    const name = wanted.name ?? (isCode ? (region.shownCode ?? region.code) : region.name);
    return regionElements(id, index.id, { ...wanted, name, nameSize: wanted.nameSize ?? content.nameSize }, region);
  });
  const scale = mapScale(id, content);
  const map: Element = { id, content: { kind: 'map', map: index.id, ...(scale ? { scale } : {}), ...(content.raiseHeight === undefined ? {} : { raiseHeight: content.raiseHeight }) } };
  return [map, ...regions, ...markerElements({ id, content }, index, [map, ...regions])];
}

/** The area of a marker follows its value: the largest is 48 px wide, and none is smaller than 14, so that it is still seen. */
const VALUE_SIZE = { most: 48, least: 14 } as const;

/** The markers of an inline map, in their order, each followed by its labels. `others`: the elements of the map so far. */
function markerElements({ id, content }: InlineMapElement, index: MapIndex, others: readonly Element[]): Element[] {
  const { markers = [], markerSize } = content;
  const sizes = markerSizes(id, markers, markerSize === 'value');
  const taken = new Set(others.map((element) => element.id));
  const parts = markers.flatMap((marker, position) => {
    const { name, lon, lat } = marker;
    const problem = (words: string): Error => new Error(`"${id}": the marker "${name}" ${words}`);
    if (!isOnMap(index, lon, lat)) throw problem(`is not on the map "${index.id}": ${lon} degrees east, ${lat} degrees north`);
    const mistake = countryMistake(index, marker);
    if (mistake) throw problem(mistake);
    const slug = marker.id ?? slugOf(name);
    if (slug === '') throw problem('needs an "id", as its name has no letters from a to z');
    const size = sizes?.[position];
    const own = markerParts(id, slug, { ...marker, nameSize: marker.nameSize ?? content.nameSize }, size);
    for (const part of own) {
      if (taken.has(part.id)) throw problem(`would be "${part.id}", and there is an element with that id already; give it an "id" of its own`);
      taken.add(part.id);
    }
    return own;
  });
  return withSides(parts, others, index);
}

/**
 * The markers with the side of their labels, and the labels lined up with it. Chosen once,
 * for a map that fills the frame and with every label shown, so that a label keeps its side
 * in every picture and every zoom.
 */
function withSides(parts: readonly Element[], others: readonly Element[], map: MapIndex): Element[] {
  const all = [...others, ...parts];
  const names = others.flatMap((element) => {
    if (element.content.kind !== 'map-region') return [];
    const box = regionBox(element.content);
    return Object.entries(regionLayout(element, all).boxes).map(([id, label]) => {
      const content = all.find((each) => each.id === id)?.content;
      return lettersBox({ ...label, x: box.x + label.x, y: box.y + label.y }, content?.kind === 'text' ? content.lines : undefined);
    });
  });
  const markers = parts.filter(({ content }) => content.kind === 'marker');
  const sides = chooseSides(markers.map((marker) => markerLabel(marker, all)), names, map);
  const sideOf = new Map(
    markers.flatMap(({ id, content }, index) => (content.kind === 'marker' ? [id, content.nameId, content.figureId].map((each) => [each, sides[index] as MarkerSide] as const) : [])),
  );
  return parts.map((part): Element => {
    const side = sideOf.get(part.id) ?? 'right';
    if (part.content.kind === 'marker') return { ...part, content: { ...part.content, labelAt: side } };
    return part.content.kind === 'text' ? { ...part, content: { ...part.content, align: ALIGN_AT[side] } } : part;
  });
}

/** The name in lower case without accents, with `-` for everything else: `Frankfurt am Main` is `frankfurt-am-main`. */
const slugOf = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Diameters by value, or undefined when all markers are equally large. */
function markerSizes(id: string, markers: readonly InlineMapMarker[], isByValue: boolean): number[] | undefined {
  if (!isByValue) {
    const odd = markers.find(({ value }) => value !== undefined);
    if (odd) throw new Error(`"${id}": the marker "${odd.name}" has a "value", which needs "markerSize": "value"`);
    return undefined;
  }
  const values = markers.map(({ name, value }) => {
    if (value === undefined || value < 0) throw new Error(`"${id}": the marker "${name}" needs a "value" of 0 or more, as "markerSize" is "value"`);
    return value;
  });
  const largest = Math.max(0, ...values);
  if (largest === 0) throw new Error(`"${id}": "markerSize" is "value", so a marker needs a "value" above 0`);
  return values.map((value) => Math.max(VALUE_SIZE.least, VALUE_SIZE.most * Math.sqrt(value / largest)));
}

/** A text beside a marker starts at it. */
const ALIGN_AT: Readonly<Record<MarkerSide, TextAlign>> = { right: 'left', left: 'right', above: 'center', below: 'center' };

/** A size other than the normal one, which is left out. */
const sizeOther = (nameSize: NameSize | undefined): { nameSize?: NameSize } => (nameSize && nameSize !== 'normal' ? { nameSize } : {});

function markerParts(mapId: string, slug: string, { name, lon, lat, figure, tone, labelAt, nameSize, country }: InlineMapMarker, size: number | undefined): Element[] {
  const id = `${mapId}-${slug}`;
  const nameId = `${id}-name`;
  const figureId = figure === undefined ? undefined : `${id}-figure`;
  return [
    {
      id,
      parentId: mapId,
      content: { kind: 'marker', lon, lat, ...(size === undefined ? {} : { size }), ...(labelAt ? { labelAt } : {}), nameId, ...(figureId ? { figureId } : {}), ...sizeOther(nameSize), ...(country ? { country } : {}) },
      ...(tone ? { tone } : {}),
    },
    label(nameId, mapId, name),
    ...(figureId && figure !== undefined ? [label(figureId, mapId, figure)] : []),
  ];
}

/** The scale of an inline map, when it wants one or a region has a value. */
function mapScale(id: string, { regions, scale }: InlineMapContent): ColorScale | undefined {
  const values = regions.flatMap((entry) => (typeof entry === 'string' || entry.value === undefined ? [] : [entry.value]));
  if (values.length === 0 && !scale) return undefined;
  try {
    return resolveScale(values, scale);
  } catch (error) {
    throw new Error(`"${id}": ${error instanceof Error ? error.message : String(error)}`);
  }
}

function regionElements(parentId: string, mapId: string, { code, name, figure, value, tone, photo, flag, nameSize }: InlineMapRegion & { name: string }, region: MapRegion): Element[] {
  const id = `${parentId}-${code.toLowerCase()}`;
  const nameId = `${id}-name`;
  const figureId = figure === undefined ? undefined : `${id}-figure`;
  return [
    { id, parentId, content: { kind: 'map-region', region: `${mapId}/${code}`, ...(value !== undefined ? { value } : {}), ...(photo === undefined ? {} : { photo }), ...(flag === undefined ? {} : { flag }), nameId, ...(figureId ? { figureId } : {}), ...sizeOther(nameSize) }, ...(tone ? { tone } : {}) },
    label(nameId, id, name, { lines: regionNameFit(name, region, nameSize).lines }),
    ...(figureId && figure !== undefined ? [label(figureId, id, figure)] : []),
  ];
}

const label = (id: string, parentId: string, words: string, { lines }: { lines?: 2 } = {}): Element => ({
  id,
  parentId,
  content: { kind: 'text', text: words, tone: 'light', style: 'title', align: 'center', ...(lines ? { lines } : {}) },
});

/** The labels of every region, and every marker with its labels. They wait hidden until a step shows them. `withQuietLabels` does the same for a map that comes back, but sees only maps that stand on their own, not one inside a group. */
export function mapLabels(elements: readonly Element[]): string[] {
  return elements.flatMap(({ id, content }) => {
    if (content.kind !== 'map-region' && content.kind !== 'marker') return [];
    return [content.kind === 'marker' ? id : undefined, content.nameId, content.figureId].filter((each) => each !== undefined);
  });
}
