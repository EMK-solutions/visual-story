/**
 * The contents of a free answer the layout can not measure: a figure without its label, words that are a number, a kind
 * that does not exist. The layout runs before the project is validated (`parseProject`), so without this check such an
 * element threw there and the model never heard what was wrong. A legend is measured by the colour scale of its map, so
 * that is checked here too. Only what the project's schema refuses too, or what
 * threw, is a fault.
 */

import { KIND_REGISTRY, RENAMED_KINDS } from '../kinds';
import { cardVariant } from '../verbs/cards';
import { withInner } from './fields';
import { PANEL_TYPE_NAMES } from './panel-types';

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The words a kind must have, each with what they are. */
const NEEDED: ReadonlyMap<string, Readonly<Record<string, string>>> = new Map<string, Readonly<Record<string, string>>>([
  ['text', { text: 'its words' }],
  ['chip', { text: 'its words' }],
  ['figure', { label: 'the words beside its number' }],
  ['stat', { label: 'the words beside its number' }],
  ['icon-label', { label: 'the words beside the icon' }],
  ['detail', { title: 'its first line' }],
  ['copy', { title: 'its first line', body: 'the words under its title' }],
  ['chapter', { label: 'the small words above its title', title: 'its first line', body: 'the words under its title' }],
  ['lane', { title: 'its name' }],
]);

/** The words a kind may have; a value that is written must be words. */
const ALLOWED: ReadonlyMap<string, readonly string[]> = new Map([
  ['figure', ['prefix', 'suffix']],
  ['stat', ['prefix', 'suffix']],
  ['shape', ['label']],
]);

/** The words of an inline card that are left out when they are empty or null (`cardElements`). */
const CARD_WORDS = ['body', 'flag'] as const;
const MOST_DECIMALS = 6;

/** The kinds a free answer is offered first, then the others. */
const KINDS: readonly string[] = [...new Set(['text', 'figure', 'panel', 'icon', 'shape', 'connector', 'path', 'drawing', ...Object.keys(KIND_REGISTRY)])];
const isKind = (kind: unknown): boolean => typeof kind === 'string' && (KINDS.includes(kind) || RENAMED_KINDS.has(kind));

const article = (kind: string): string => (/^[aeiou]/.test(kind) ? 'an' : 'a');

/** A written value in a fault: short, as JSON. */
function shown(value: unknown): string {
  if (Array.isArray(value)) return 'a list';
  return isRecord(value) ? 'an object' : JSON.stringify(value);
}

const notWords = (at: string, key: string, kind: string, value: unknown): string => `${at}: the "${key}" of ${article(kind)} ${kind} is ${shown(value)}; write words in quotes: "${key}": "…".`;

function wordFaults(at: string, kind: string, content: Json): string[] {
  const needed = Object.entries(NEEDED.get(kind) ?? {}).flatMap(([key, what]) => {
    if (content[key] === undefined) return [`${at}: ${article(kind)} ${kind} needs a "${key}", ${what}: write "${key}": "…" in its "content".`];
    return typeof content[key] === 'string' ? [] : [notWords(at, key, kind, content[key])];
  });
  const allowed = (ALLOWED.get(kind) ?? []).filter((key) => content[key] !== undefined && typeof content[key] !== 'string').map((key) => notWords(at, key, kind, content[key]));
  return [...needed, ...allowed];
}

/** The number of a figure and its decimals. A panel of the preset `figure` reads another `value` as 0, so only its decimals are checked. */
function numberFaults(at: string, kind: string, content: Json): string[] {
  const isPreset = kind === 'panel' && content.preset === 'figure';
  if (kind !== 'figure' && kind !== 'stat' && !isPreset) return [];
  const { value, decimals } = content;
  const hasValue = isPreset || (typeof value === 'number' && Number.isFinite(value));
  const hasDecimals = decimals === undefined || (typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 0 && decimals <= MOST_DECIMALS);
  return [
    ...(hasValue ? [] : [`${at}: the "value" of a ${kind} is ${value === undefined ? 'missing' : shown(value)}; write a number without quotes, its unit in "suffix".`]),
    ...(hasDecimals ? [] : [`${at}: "decimals" is ${shown(decimals)}; write a whole number from 0 to ${MOST_DECIMALS}.`]),
  ];
}

const flagText = (flag: unknown): unknown => (isRecord(flag) ? flag.text : flag);

/** An inline card (`title`), or a row of an inline list. */
function cardFaults(at: string, what: string, content: Json): string[] {
  const title = typeof content.title === 'string' ? [] : [content.title === undefined ? `${at}: ${what} needs a "title", its words: write "title": "…".` : notWords(at, 'title', 'card', content.title)];
  const written = CARD_WORDS.filter((key) => Boolean(content[key]) && typeof (key === 'flag' ? flagText(content.flag) : content[key]) !== 'string').map((key) => notWords(at, key, 'card', content[key]));
  const caption = content.caption !== undefined && typeof content.caption !== 'string' ? [notWords(at, 'caption', 'card', content.caption)] : [];
  return [...title, ...written, ...caption];
}

function compositeFaults(at: string, kind: string, content: Json): string[] {
  // A `detail` becomes a card, which leaves an empty body out.
  if (kind === 'detail') return content.body && typeof content.body !== 'string' ? [notWords(at, 'body', kind, content.body)] : [];
  if (kind === 'card') {
    const variants: readonly string[] = cardVariant.options;
    const isInline = 'title' in content;
    // A bare card (its parts are elements of their own) has two more variants, which its schema checks.
    const variant = isInline && content.variant && !variants.includes(String(content.variant)) ? [`${at}: the "variant" of a card is ${shown(content.variant)}; write one of ${variants.join(', ')}.`] : [];
    return isInline ? [...cardFaults(at, 'a card', content), ...variant] : [];
  }
  if (kind !== 'list' || !('items' in content)) return [];
  if (!Array.isArray(content.items)) return [`${at}: the "items" of a list are ${shown(content.items)}; write a list of words: "items": ["…", "…"].`];
  const title = content.title && typeof content.title !== 'string' ? [notWords(at, 'title', 'list', content.title)] : [];
  const items = list(content.items).flatMap((item, index) => {
    if (typeof item === 'string') return [];
    const place = `${at}, item ${index + 1}`;
    return isRecord(item) ? cardFaults(place, 'an item', item) : [`${place} is ${shown(item)}; write words in quotes, or an object with a "title".`];
  });
  return [...title, ...items];
}

function faultsOf(element: unknown, index: number): string[] {
  if (!isRecord(element)) return [];
  const at = `Element "${typeof element.id === 'string' ? element.id : String(index + 1)}"`;
  const { content } = element;
  if (!isRecord(content)) return [`${at}: it needs a "content", an object with its "kind".`];
  const { kind } = content;
  if (typeof kind !== 'string' || !isKind(kind)) {
    const isPanelType = PANEL_TYPE_NAMES.some((name) => name === kind);
    const wanted = isPanelType ? `write "kind": "panel" with "type": ${shown(kind)}` : `write one of ${KINDS.join(', ')}`;
    return [`${at}: the "kind" of its content is ${kind === undefined ? 'missing' : `${shown(kind)}, which does not exist`}; ${wanted}.`];
  }
  return [...wordFaults(at, kind, content), ...numberFaults(at, kind, content), ...compositeFaults(at, kind, content)];
}

const isFinite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isScale = (scale: unknown): boolean => isRecord(scale) && isFinite(scale.min) && isFinite(scale.max) && Array.isArray(scale.breaks) && scale.breaks.every(isFinite);
const SCALE_FORM = '"scale": { "min": …, "max": …, "breaks": [ … ] }';

/** A legend whose map is not there, or has no colour scale the legend could show. */
function legendFaults(elements: readonly unknown[]): string[] {
  const maps = new Map(elements.flatMap((element) => (isRecord(element) && isRecord(element.content) && element.content.kind === 'map' ? [[element.id, element.content] as const] : [])));
  return elements.flatMap((element) => {
    if (!isRecord(element) || !isRecord(element.content) || element.content.kind !== 'legend') return [];
    const { mapId } = element.content;
    const at = `Element "${String(element.id)}"`;
    const map = maps.get(mapId);
    if (map === undefined) return [`${at}: the "mapId" of a legend is ${mapId === undefined ? 'missing' : `${shown(mapId)}, which is no map`}; write the id of the map it explains, or leave the legend out.`];
    return isScale(map.scale) ? [] : [`${at}: the map ${shown(mapId)} has no colour scale to explain; give the map ${SCALE_FORM}, with numbers only, or leave the legend out.`];
  });
}

/** The faults of the contents of `elements` (templates already filled in) and of everything inside them. */
export function contentFaults(elements: readonly unknown[]): string[] {
  return [...elements.flatMap((element, index) => withInner(element).flatMap((inner) => faultsOf(inner, index))), ...legendFaults(elements.flatMap(withInner))];
}
