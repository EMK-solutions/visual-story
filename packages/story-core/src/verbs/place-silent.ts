import type { Element, ElementState } from '../types';
import type { PlaceBody } from './place-types';

/** Parts of a picture that come, or change, without a line: headers, the divider, quiet children and dimmed elements. */

/** Opacity of the elements a picture keeps in the background: words stay readable on the dark frame, near 3:1. */
export const DIM_OPACITY = 0.4;
/** The same for a card, a number, a list or a box with a fill. Its words fade over the faded fill, so they need more to be read. */
export const DIM_SURFACE_OPACITY = 0.55;

/** How visible an element is in the background. */
export function dimOpacity({ content }: Element): number {
  const hasWordsOnFill = content.kind === 'group' || content.kind === 'stat' || ((content.kind === 'card' || content.kind === 'list') && content.surface !== 'none');
  return hasWordsOnFill ? DIM_SURFACE_OPACITY : DIM_OPACITY;
}

/** The headers and the divider. The picture lists them, and no beat is about them. */
export const silentIds = ({ headers = [], divider }: PlaceBody): string[] => [...headers, ...(divider === undefined ? [] : [divider])];

/**
 * The new silent elements that come with a new thing of the body: a header with the first
 * new item of its column or row, the divider with the first beat (`first`). One that is
 * in no list comes before them all, as the title does.
 */
export function silentLeads(body: PlaceBody, isNew: (id: string) => boolean, first: string | undefined): Record<string, string[]> {
  const groups = body.columns ?? body.rows ?? [];
  const pairs = (body.headers ?? []).map((header, index): [string | undefined, string] => [groups[index]?.find(isNew), header]);
  const all = [...pairs, ...(body.divider === undefined ? [] : [[first, body.divider] as [string | undefined, string]])].filter(([, silent]) => isNew(silent));
  return all.reduce<Record<string, string[]>>((leads, [item, silent]) => (item === undefined ? leads : { ...leads, [item]: [...(leads[item] ?? []), silent] }), {});
}

/** The boxes with those of `dimmed` in the background. Their parts and lines follow. */
export function withDimmed(boxes: Readonly<Record<string, ElementState>>, dimmed: readonly string[], opacityOf: (id: string) => number): Record<string, ElementState> {
  return Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, dimmed.includes(id) ? { ...box, opacity: opacityOf(id) } : box]));
}

export function assertDimmed(dimmed: readonly string[], listed: readonly string[]): void {
  const stranger = dimmed.find((id) => !listed.includes(id));
  if (stranger !== undefined) throw new Error(`"place": "${stranger}" in "dimmed" is not in the picture; list it in the title or the body, or dim what is not listed with "others": "dim"`);
}

export function assertQuiet(quiet: readonly string[], children: readonly string[]): void {
  const stranger = quiet.find((id) => !children.includes(id));
  if (stranger !== undefined) throw new Error(`"place": "${stranger}" in "quiet" is not in "inside"; only what comes into an element can come without a line`);
}
