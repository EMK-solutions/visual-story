import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import type { Element } from '../types';
import type { Box } from '../verbs/arrange';
import type { KnownSizes } from '../free/arrange';
import { startStory } from '../verbs/builder';
import { linkId } from '../verbs/explain';
import { TIMELINE } from '../verbs/geometry/timeline';
import { placeBody } from '../verbs/place-layouts';
import { itemSpec, type ItemSpec } from '../verbs/place-size';
import type { PlaceBody } from '../verbs/place-types';
import type { DiagramContents, DiagramLines, DiagramName } from './types';

export { DIAGRAMS, DIAGRAM_LINES, type DiagramLines, type DiagramName } from './types';

/**
 * A diagram in a leaf area (P5.1): its items placed by spec v2's pure geometry (`placeBody`) in the leaf's
 * box (F1), and its lines, which come from its ids (F2) and which the engine draws (F3).
 */

/** The look of each diagram's lines when `lines` is omitted (terms.md). */
export const DIAGRAM_DEFAULT_LINES: Readonly<Record<DiagramName, DiagramLines>> = {
  flow: 'arrows',
  timeline: 'line',
  tree: 'elbow',
  hub: 'none',
  cycle: 'arrows',
  'in-out': 'arrows',
};

/** One line of a diagram: the connector the engine draws. */
export interface DiagramLine {
  id: string;
  fromId: string;
  toId: string;
  arrow: 'end' | 'none';
  route?: 'elbow';
}

/** The smallest share of its own size at which a panel in a diagram is placed (F1). */
const PANEL_MIN = 0.3;
const PLACE_PREFIX = '"place": ';

/** The ids a diagram places, in reading order: flow, timeline, cycle `ids`; tree, hub `[main, ...ids]`; in-out `[...inputs, main, ...outputs]`. */
export function diagramIds(entry: DiagramContents): string[] {
  const main = entry.main === undefined ? [] : [entry.main];
  if (entry.diagram === 'in-out') return [...(entry.inputs ?? []), ...main, ...(entry.outputs ?? [])];
  if (entry.diagram === 'tree' || entry.diagram === 'hub') return [...main, ...(entry.ids ?? [])];
  return [...(entry.ids ?? [])];
}

/** The pairs a diagram joins, from its ids (F2). */
function pairsOf(entry: DiagramContents): Array<[string, string]> {
  const ids = entry.ids ?? [];
  const main = entry.main ?? '';
  switch (entry.diagram) {
    case 'flow':
    case 'timeline':
      return ids.slice(1).map((to, index): [string, string] => [ids[index] as string, to]);
    case 'cycle': {
      const next = ids.slice(1).map((to, index): [string, string] => [ids[index] as string, to]);
      const [first] = ids;
      const last = ids[ids.length - 1];
      return first !== undefined && last !== undefined && ids.length > 2 ? [...next, [last, first]] : next;
    }
    case 'tree':
    case 'hub':
      return ids.map((to): [string, string] => [main, to]);
    case 'in-out':
      return [...(entry.inputs ?? []).map((from): [string, string] => [from, main]), ...(entry.outputs ?? []).map((to): [string, string] => [main, to])];
  }
}

/** The lines of a diagram (F2), ids by `linkId(from, to, { arrow, route })`. */
export function diagramLines(entry: DiagramContents): DiagramLine[] {
  const look = entry.lines ?? DIAGRAM_DEFAULT_LINES[entry.diagram];
  if (look === 'none') return [];
  const arrow = look === 'arrows' ? 'end' : 'none';
  const route = look === 'elbow' ? ('elbow' as const) : undefined;
  return pairsOf(entry).map(([fromId, toId]) => ({
    id: linkId(fromId, toId, { arrow, ...(route ? { route } : {}) }),
    fromId,
    toId,
    arrow,
    ...(route ? { route } : {}),
  }));
}

/** A timeline that goes down: spec v2's `timeline` only runs across, so the geometry of a `sequence` places it (RS P4.1). */
const isTimelineDown = (entry: DiagramContents): boolean => entry.diagram === 'timeline' && entry.direction === 'down';

/** What the geometry of a `sequence` says about its steps, in the words of a timeline. */
const inTimelineWords = (message: string): string => message.replace(' in a sequence: ', ' in a timeline: ').replace(/fewer steps$/, 'fewer stops');

/** The body of spec v2 that places a diagram (F1). */
function bodyOf(entry: DiagramContents): PlaceBody {
  const ids = entry.ids ?? [];
  const main = entry.main ?? '';
  const size = entry.size === undefined ? {} : { size: entry.size };
  switch (entry.diagram) {
    case 'flow':
      return { layout: 'sequence', items: ids, ...(entry.direction === undefined ? {} : { direction: entry.direction }), ...size };
    case 'timeline':
      return isTimelineDown(entry) ? { layout: 'sequence', direction: 'down', items: ids, ...size } : { layout: 'timeline', items: ids, ...size };
    case 'tree':
      return { layout: 'tree', main, items: ids, ...size };
    case 'hub':
      return { layout: 'ring', main, items: ids, ...size };
    case 'cycle':
      return { layout: 'cycle', items: ids, ...size };
    case 'in-out':
      return { layout: 'sides', main, columns: [entry.inputs ?? [], entry.outputs ?? []], ...size };
  }
}

interface DiagramInput {
  elements: readonly Element[];
  sizes: KnownSizes;
  unit: number;
  where: string;
  leafName: string;
  /** What the items' words are measured with (omitted: the estimate). Panels keep their own size. */
  measuring?: Measuring;
}

/** What spec v2's layouts need to know of each id: a panel its own size, any other element what `itemSpec` measures. */
function specsOf(ids: readonly string[], { elements, sizes, unit, measuring }: DiagramInput): Record<string, ItemSpec> {
  const draft = startStory({ id: 'diagram', elements: [...elements] });
  return Object.fromEntries(
    ids.map((id) => {
      const size = sizes.get(id);
      const spec: ItemSpec = size ? { size: { width: size.width * unit, height: size.height * unit }, min: PANEL_MIN, name: id } : itemSpec(draft, id, 'whole', unit, measuring ?? ESTIMATE_MEASURING);
      return [id, spec];
    }),
  );
}

/** The boxes of a diagram in a leaf (F1), or the fault; `where` and `leafName` name it in the fault. */
export function diagramBoxes(entry: DiagramContents, leaf: Box, input: DiagramInput): { boxes: Record<string, Box>; lines: DiagramLine[]; fault?: string } {
  const ids = diagramIds(entry);
  try {
    // A sequence has no upper limit: the stops are counted by the rule of the timeline across.
    if (isTimelineDown(entry)) TIMELINE.assert?.({ layout: 'timeline', items: ids });
    const placed = placeBody(bodyOf(entry), leaf, specsOf(ids, input), input.unit);
    const boxes = Object.fromEntries(
      ids.flatMap((id) => {
        const state = placed.boxes[id];
        return state === undefined ? [] : [[id, { x: state.x, y: state.y, width: state.width, height: state.height }]];
      }),
    );
    return { boxes, lines: diagramLines(entry) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const text = message.startsWith(PLACE_PREFIX) ? message.slice(PLACE_PREFIX.length) : message;
    return { boxes: {}, lines: [], fault: `${input.where}: contents.${input.leafName}: ${isTimelineDown(entry) ? inTimelineWords(text) : text}` };
  }
}
