import { z } from 'zod';
import { MAP_IDS, getMap } from '../maps';
import type { MapRegion } from '../maps/types';
import { regionNameFit } from '../maps/label-size';
import { TONE_ROLES, type Element, type ToneRole } from '../types';

/**
 * A map written inline in a script: the map and the regions the story acts on.
 * Its elements are the map, one region per entry (`<map>-<code in lower case>`)
 * and the region's labels, `<region>-name` and `<region>-figure`.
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
  /** Shown below the name when a step asks for it. */
  figure?: string;
  /** Its colour when it is highlighted. Omitted: `primary`. */
  tone?: ToneRole;
}

export interface InlineMapContent {
  kind: 'map';
  map: string;
  /** The regions the story acts on. A string is a code. All others are part of the backdrop. */
  regions: Array<string | InlineMapRegion>;
  /** How the regions are named. Omitted: `full`. */
  names?: NameForm;
}

export interface InlineMapElement {
  id: string;
  content: InlineMapContent;
  /** A map stands on its own. */
  parentId?: undefined;
}

const text = z.string().min(1);
const notYet = (field: string) => z.never({ error: `"${field}" is not supported yet` }).optional();

const inlineMapContent = z.strictObject({
  kind: z.literal('map'),
  map: text,
  regions: z.array(
    z.union([text, z.strictObject({ code: text, name: text.optional(), names: z.enum(NAME_FORMS).optional(), figure: text.optional(), tone: z.enum(TONE_ROLES as [ToneRole, ...ToneRole[]]).optional(), value: notYet('value') })]),
  ),
  names: z.enum(NAME_FORMS).optional(),
  scale: notYet('scale'),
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

/** A map element, its regions and their labels. */
export function mapElements({ id, content }: InlineMapElement): Element[] {
  const index = getMap(content.map);
  if (!index) throw new Error(`"${id}": unknown map "${content.map}"; there is ${MAP_IDS.map((each) => `"${each}"`).join(', ')}`);
  const seen = new Set<string>();
  const regions = content.regions.flatMap((entry) => {
    const wanted: InlineMapRegion = typeof entry === 'string' ? { code: entry } : entry;
    const region = index.regions.find(({ code }) => code === wanted.code);
    if (!region) throw new Error(`"${id}": the map "${index.id}" has no region "${wanted.code}"; it has ${index.regions.map(({ code }) => code).join(', ')}`);
    if (seen.has(region.code)) throw new Error(`"${id}": region "${region.code}" is listed twice`);
    seen.add(region.code);
    const isCode = (wanted.names ?? content.names) === 'code';
    const name = wanted.name ?? (isCode ? (region.shownCode ?? region.code) : region.name);
    return regionElements(id, index.id, { ...wanted, name }, region);
  });
  return [{ id, content: { kind: 'map', map: index.id } }, ...regions];
}

function regionElements(parentId: string, mapId: string, { code, name, figure, tone }: InlineMapRegion & { name: string }, region: MapRegion): Element[] {
  const id = `${parentId}-${code.toLowerCase()}`;
  const nameId = `${id}-name`;
  const figureId = figure === undefined ? undefined : `${id}-figure`;
  return [
    { id, parentId, content: { kind: 'region', region: `${mapId}/${code}`, nameId, ...(figureId ? { figureId } : {}) }, ...(tone ? { tone } : {}) },
    label(nameId, id, name, regionNameFit(name, region).lines),
    ...(figureId && figure !== undefined ? [label(figureId, id, figure)] : []),
  ];
}

const label = (id: string, parentId: string, words: string, lines?: 2): Element => ({ id, parentId, content: { kind: 'text', text: words, tone: 'light', style: 'title', align: 'center', ...(lines ? { lines } : {}) } });

/** The labels of every region. They wait hidden until a step shows them. */
export function regionLabels(elements: readonly Element[]): string[] {
  return elements.flatMap(({ content }) => (content.kind === 'region' ? [content.nameId, content.figureId].filter((id) => id !== undefined) : []));
}
