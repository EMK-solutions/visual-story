import { kindSpec } from '../kinds';
import { measureLayout } from '../layout';
import { childrenOf, parentOrder, toRelative } from '../nesting';
import type { Element, ElementState, FrameLayout, GroupLayout } from '../types';

/** Room around a group's children, at the group's base size. */
const GROUP_PADDING = 28;
const GROUP_GAP = 20;
/** Height of the band that holds a group's title child, at the group's base size. */
const TITLE_BAND = 72;

/**
 * Children's boxes inside a composite, as fractions of its box. Measured once at
 * the parent's base size, so a composite looks the same in every still and at
 * every size. The title child (a group's `titleId`) fills a header band; the other
 * children share the body.
 */
export function childLayout(parent: Element, children: readonly Element[]): Record<string, ElementState> {
  if (children.length === 0) return {};
  const size = kindSpec(parent.content.kind).baseSize;
  const titleId = parent.content.kind === 'group' ? parent.content.titleId : undefined;
  const title = children.find((child) => child.id === titleId);
  const body = children.filter((child) => child !== title);
  const inner = { x: GROUP_PADDING, y: GROUP_PADDING, width: size.width - GROUP_PADDING * 2, height: size.height - GROUP_PADDING * 2 };
  const band = title ? TITLE_BAND : 0;
  const world: Record<string, ElementState> = {};
  if (title) world[title.id] = { x: inner.x, y: inner.y, width: inner.width, height: band, opacity: 1 };
  const bodyBox = { ...inner, y: inner.y + (title ? band + GROUP_GAP : 0), height: inner.height - (title ? band + GROUP_GAP : 0) };
  if (body.length > 0) {
    const layout = parent.content.kind === 'group' ? parent.content.layout : undefined;
    Object.assign(world, measureLayout(bodyGrid(body, layout ?? 'column'), bodyBox));
  }
  const whole = { x: 0, y: 0, width: size.width, height: size.height };
  const relative: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(world)) relative[id] = toRelative(box, whole);
  return relative;
}

function bodyGrid(body: readonly Element[], layout: GroupLayout): FrameLayout {
  const count = body.length;
  const columns = layout === 'column' ? 1 : layout === 'row' ? count : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  return {
    display: 'grid',
    gap: GROUP_GAP,
    columns: Array.from({ length: columns }, () => ({ fr: 1 })),
    rows: Array.from({ length: rows }, () => ({ fr: 1 })),
    align: 'stretch',
    justify: 'stretch',
    children: body.map((child) => ({ id: child.id })),
  };
}

/**
 * A still's states with every child of a placed composite added: verbs place only
 * top-level elements, and children follow their parent. A child state already
 * present wins.
 */
export function withChildren(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  if (!elements.some((element) => element.parentId != null)) return states;
  const next = { ...states };
  for (const parent of parentOrder(elements)) {
    if (!next[parent.id]) continue;
    const children = childrenOf(elements, parent.id);
    if (children.length === 0) continue;
    const layout = childLayout(parent, children);
    for (const child of children) {
      const box = layout[child.id];
      if (!next[child.id] && box) next[child.id] = box;
    }
  }
  return next;
}

/** States of top-level elements only: what verbs read and write. */
export function topLevel(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  const nested = new Set(elements.filter((element) => element.parentId != null).map((element) => element.id));
  if (nested.size === 0) return states;
  const next: Record<string, ElementState> = {};
  for (const [id, state] of Object.entries(states)) if (!nested.has(id)) next[id] = state;
  return next;
}

/** Verbs place top-level elements; a child moves with its parent. */
export function assertTopLevel(elements: readonly Element[], states: Record<string, ElementState>): void {
  for (const id of Object.keys(states)) {
    const element = elements.find((item) => item.id === id);
    if (element?.parentId != null) {
      throw new Error(`"${id}" is inside "${element.parentId}"; place "${element.parentId}" instead, and "${id}" moves with it`);
    }
  }
}
