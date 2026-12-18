import { ESTIMATE_MEASURING, measuredSize, type Measuring } from '../measure';
import { textKindOf } from '../text-styles';
import type { Element } from '../types';
import type { CompositeLayout } from './children';

/**
 * A list without paper (`surface: 'none'`): a label, with its icon before it, and its
 * points below, smaller and indented. All in design pixels at natural size, with no
 * padding, so the labels of a column line up with the loose texts between them.
 */

/** Height of the label, which is that of a text in a list, and of a point: 24 px type. */
const LABEL_HEIGHT = 64;
export const POINT_HEIGHT = 46;
/** Space above each point. */
const POINT_GAP = 8;
/** How far the points stand right of the label. */
const POINT_INDENT = 36;
/** The bullet and the space after it, as the player draws them before the words. */
const BULLET_ROOM = 24;
const ICON_SIZE = 64;
const ICON_GAP = 16;

/** Natural height of a label with so many points. */
export const bareListHeight = (points: number): number => LABEL_HEIGHT + points * (POINT_GAP + POINT_HEIGHT);

/** `measuring`: what its words are measured with (omitted: the estimate). */
export function bareListLayout(children: readonly Element[], titleId: string | undefined, _elements: readonly Element[], measuring: Measuring = ESTIMATE_MEASURING): CompositeLayout {
  const title = children.find(({ id }) => id === titleId);
  const icon = children.find(({ content }) => content.kind === 'icon');
  const points = children.filter((child) => child !== title && child !== icon);
  const left = icon ? ICON_SIZE + ICON_GAP : 0;
  const top = title || icon ? LABEL_HEIGHT + POINT_GAP : 0;
  const widthOf = ({ content, look }: Element, height: number): number => (content.kind === 'text' ? measuredSize(measuring, content.text, textKindOf(content), height, 1, look?.weight).width : 0);
  const boxes: CompositeLayout['boxes'] = {
    ...(icon ? { [icon.id]: { x: 0, y: (LABEL_HEIGHT - ICON_SIZE) / 2, width: ICON_SIZE, height: ICON_SIZE } } : {}),
    ...(title ? { [title.id]: { x: left, y: 0, width: widthOf(title, LABEL_HEIGHT), height: LABEL_HEIGHT } } : {}),
    ...Object.fromEntries(points.map((point, index) => [point.id, { x: left + POINT_INDENT, y: top + index * (POINT_HEIGHT + POINT_GAP), width: BULLET_ROOM + widthOf(point, POINT_HEIGHT), height: POINT_HEIGHT }])),
  };
  const all = Object.values(boxes);
  return { size: { width: Math.max(0, ...all.map(({ x, width }) => x + width)), height: Math.max(0, ...all.map(({ y, height }) => y + height)) }, boxes };
}
