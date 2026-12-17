import { CLOSE_SIZES, NAME_CLOSE_FONT } from '../maps/label-size';
import { childrenOf, isAttached, resolveWorldStates, toRelative } from '../nesting';
import type { Camera, Element, ElementState, Frame } from '../types';
import { bounds, type Box } from './arrange';
import { cornerBox, labelBoxesAt, regionBox, type Corner } from './map-layout';

/**
 * A region that has left its map and stands in a corner of the frame, with its name beside
 * it: the legend of the picture that follows. It is the same element as on the map, in its
 * own proportions, and the name stays its child.
 */

/** Measures in frame pixels: the most room the region may take, the type of its name, and the space between both. */
export const CORNER_REGION = { width: 260, height: 200, nameFont: NAME_CLOSE_FONT, nameGap: 24 } as const;

const VISIBLE = 0.01;
/** Boxes this close are the same box. */
const SAME_BOX = 0.01;

/** The region and its name in a corner of the frame. Labels are shares of the region's box, as children are stored; the figure waits, hidden, under the name. `block`: what shows. */
export function regionInCorner({ elements, frame }: { elements: readonly Element[]; frame: Frame }, regionId: string, corner: Corner): { region: ElementState; labels: Record<string, ElementState>; block: Box } {
  const element = elements.find(({ id }) => id === regionId);
  if (element?.content.kind !== 'map-region') throw new Error(`"${regionId}" is not a region of a map`);
  const { content } = element;
  const natural = regionBox(content);
  const scale = Math.min(CORNER_REGION.width / natural.width, CORNER_REGION.height / natural.height);
  const view: Camera = { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const box = cornerBox({ width: natural.width * scale, height: natural.height * scale }, view, corner);
  const region: ElementState = { ...box, opacity: 1, detached: true };
  const around = labelBoxesAt(element, elements, CORNER_REGION.nameFont * CLOSE_SIZES[content.nameSize ?? 'normal']);
  const name = content.nameId === undefined ? undefined : around[content.nameId];
  if (!name) return { region, labels: {}, block: box };
  // The name is in the middle of the region's height, on the side away from the edge of the frame.
  const placed = Object.fromEntries(
    Object.entries(around).map(([id, label]): [string, Box] => [
      id,
      { ...label, x: corner.endsWith('right') ? box.x - CORNER_REGION.nameGap - label.width : box.x + box.width + CORNER_REGION.nameGap, y: box.y + (box.height - name.height) / 2 + label.y },
    ]),
  );
  const labels = Object.fromEntries(Object.entries(placed).map(([id, label]) => [id, toRelative({ ...label, opacity: id === content.nameId ? 1 : 0 }, box)]));
  return { region, labels, block: bounds([box, placed[content.nameId as string] as Box]) as Box };
}

/** Whether a label, as a share of its region's box, stands left or right of the region. On a region or under it, it doesn't. */
const isBeside = ({ x, width }: ElementState): boolean => x + width <= 0 || x >= 1;

/** A region on its own whose name stands beside it, as in a corner. */
export function isInCorner(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, id: string): boolean {
  const element = elements.find((each) => each.id === id);
  return element?.content.kind === 'map-region' && states[id]?.detached === true && labelsBeside(elements, states, id).length > 0;
}

/** The labels of a region that stand beside it on a still, with their states as stored. */
function labelsBeside(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, regionId: string): Array<[string, ElementState]> {
  return childrenOf(elements, regionId).flatMap((label): Array<[string, ElementState]> => {
    const state = states[label.id];
    return state && isAttached(label, state) && isBeside(state) ? [[label.id, state]] : [];
  });
}

/**
 * The names beside regions that stay in their corner from one still to the next, or that fade
 * there. Every still lays out the children of what it shows anew, and would put them back on
 * their region.
 */
export function keptBeside(elements: readonly Element[], before: Readonly<Record<string, ElementState>> | undefined, next: Readonly<Record<string, ElementState>>): Record<string, ElementState> {
  if (!before) return {};
  const stays = (id: string): boolean => {
    const [was, is] = [before[id], next[id]];
    return was?.detached === true && is?.detached === true && (is.opacity <= VISIBLE || (['x', 'y', 'width', 'height'] as const).every((side) => Math.abs(was[side] - is[side]) < SAME_BOX));
  };
  return Object.fromEntries(elements.filter(({ id, content }) => content.kind === 'map-region' && stays(id)).flatMap(({ id }) => labelsBeside(elements, before, id)));
}

/** The box that a region on its own takes together with its labels that show, for what has to keep clear of it. Other elements: their own box. `states`: all of a still, as stored. */
export function boxWithLabels(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, id: string): Box | undefined {
  const world = resolveWorldStates(elements, states);
  const own = world[id];
  const element = elements.find((each) => each.id === id);
  if (!own || element?.content.kind !== 'map-region' || isAttached(element, states[id])) return own;
  const labels = childrenOf(elements, id).flatMap((label) => {
    const box = world[label.id];
    return box && isAttached(label, states[label.id]) && box.opacity > VISIBLE ? [box] : [];
  });
  return bounds([own, ...labels]) ?? own;
}
