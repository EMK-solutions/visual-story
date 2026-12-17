/**
 * Labels of the key snapshots of a story: how many lead elements a picture has,
 * how they are arranged, what they are, how the picture is reached and what it is for.
 * Report only: nothing here is part of validation.
 */

import { resolveWorldStates } from './nesting';
import type { Camera, Element, ElementState, Project, Snapshot } from './types';

export type Arrangement = 'one' | 'pair' | 'row' | 'column' | 'grid' | 'hub' | 'flow' | 'stack' | 'chart' | 'map' | 'scene' | 'free';
export type ElementType = 'card' | 'number' | 'icon-label' | 'list' | 'chart' | 'drawing' | 'map' | 'photo' | 'text';
export type MoveIn = 'first' | 'zoom-in' | 'zoom-out' | 'travel' | 'grows' | 'replace' | 'changes';
export type FrameRole = 'opening' | 'overview' | 'detail' | 'closing';

export interface FrameLabels {
  snapshotId: string;
  title: string;
  /** 0-based position among the key snapshots. */
  index: number;
  leadIds: string[];
  count: number;
  arrangement: Arrangement;
  types: ElementType[];
  moveIn: MoveIn;
  role: FrameRole;
}

export const countBucket = (count: number): string => (count >= 7 ? '7+' : String(count));

const MIN_OPACITY = 0.5;
const BACKDROP_SHARE = 0.5;
const NOT_LEAD_KINDS: readonly string[] = ['lane', 'plate', 'connector', 'path', 'legend', 'map-region', 'marker'];
const ROW_TOLERANCE = 0.15;
const STACK_TOLERANCE = 0.1;
const ZOOM_IN_RATIO = 0.8;
const ZOOM_OUT_RATIO = 1.25;
const TRAVEL_SHARE = 0.25;
const HUB_AREA_RATIO = 2;

interface Placed {
  id: string;
  box: ElementState;
}

interface Seen {
  elements: readonly Element[];
  visible: Placed[];
  camera: Camera;
}

const area = ({ width, height }: { width: number; height: number }): number => width * height;
const centreX = (box: ElementState): number => box.x + box.width / 2;
const centreY = (box: ElementState): number => box.y + box.height / 2;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return 0;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function overlapArea(a: ElementState, b: Camera): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function seeSnapshot(project: Project, snapshot: Snapshot): Seen {
  const { elements } = project.story;
  const world = resolveWorldStates(elements, snapshot.states);
  const visible = elements
    .filter((element) => world[element.id] && (world[element.id].opacity ?? 1) >= MIN_OPACITY)
    .map((element) => ({ id: element.id, box: world[element.id] }));
  const { designWidth, designHeight } = project.frame;
  return { elements, visible, camera: snapshot.camera ?? { x: 0, y: 0, width: designWidth, height: designHeight } };
}

const elementOf = (seen: Seen, id: string): Element | undefined => seen.elements.find((element) => element.id === id);

function isTopLevel(seen: Seen, element: Element): boolean {
  if (!element.parentId) return true;
  return elementOf(seen, element.parentId)?.content.kind === 'group';
}

function isBackdrop(seen: Seen, { id, box }: Placed): boolean {
  const kind = elementOf(seen, id)?.content.kind;
  return (kind === 'shape' || kind === 'drawing') && overlapArea(box, seen.camera) >= BACKDROP_SHARE * area(seen.camera);
}

function isLead(seen: Seen, placed: Placed): boolean {
  const element = elementOf(seen, placed.id);
  if (!element || !isTopLevel(seen, element)) return false;
  const { content } = element;
  if (content.kind === 'group' || NOT_LEAD_KINDS.includes(content.kind)) return false;
  if (content.kind === 'text' && (content.style === 'title' || content.style === 'caption')) return false;
  return !isBackdrop(seen, placed);
}

function typeOf(kind: string): ElementType | null {
  if (kind.includes('chart') || kind.includes('bar')) return 'chart';
  const types: Record<string, ElementType> = {
    card: 'card',
    detail: 'card',
    copy: 'card',
    chapter: 'card',
    list: 'list',
    stat: 'number',
    icon: 'icon-label',
    'icon-label': 'icon-label',
    chip: 'icon-label',
    text: 'text',
    drawing: 'drawing',
    map: 'map',
  };
  return types[kind] ?? null;
}

function typesOf(seen: Seen, leads: readonly Placed[]): ElementType[] {
  const found = new Set<ElementType>();
  for (const { id } of leads) {
    const type = typeOf(elementOf(seen, id)?.content.kind ?? '');
    if (type) found.add(type);
  }
  return [...found].sort();
}

/** Indices of the groups that `values` fall into, one group per run within `tolerance` of its first. */
function clusters(values: readonly number[], tolerance: number): number[][] {
  const order = values.map((value, index) => index).sort((a, b) => values[a] - values[b]);
  const groups: number[][] = [];
  for (const index of order) {
    const group = groups[groups.length - 1];
    if (group && values[index] - values[group[0]] <= tolerance) group.push(index);
    else groups.push([index]);
  }
  return groups;
}

function isHub(leads: readonly Placed[]): boolean {
  return leads.some((lead, index) => {
    const others = leads.filter((_, other) => other !== index);
    if (area(lead.box) < HUB_AREA_RATIO * median(others.map(({ box }) => area(box)))) return false;
    const xs = others.map(({ box }) => centreX(box));
    const ys = others.map(({ box }) => centreY(box));
    return (
      centreX(lead.box) >= Math.min(...xs) && centreX(lead.box) <= Math.max(...xs) &&
      centreY(lead.box) >= Math.min(...ys) && centreY(lead.box) <= Math.max(...ys)
    );
  });
}

function isStack(leads: readonly Placed[]): boolean {
  const sorted = [...leads].sort((a, b) => a.box.y - b.box.y);
  const first = sorted[0].box;
  return sorted.every(({ box }, index) => {
    const isAligned = Math.abs(box.x - first.x) <= STACK_TOLERANCE * first.width && Math.abs(box.width - first.width) <= STACK_TOLERANCE * first.width;
    const previous = sorted[index - 1]?.box;
    return isAligned && (!previous || box.y < previous.y + previous.height);
  });
}

function isGrid(rows: number[][], columns: number[][], count: number): boolean {
  if (rows.length < 2 || columns.length < 2) return false;
  const inBig = (groups: number[][]) => groups.filter((group) => group.length >= 2).reduce((sum, group) => sum + group.length, 0);
  return inBig(rows) === count && inBig(columns) === count;
}

function gridArrangement(leads: readonly Placed[]): Arrangement {
  const rows = clusters(leads.map(({ box }) => centreY(box)), ROW_TOLERANCE * median(leads.map(({ box }) => box.height)));
  const columns = clusters(leads.map(({ box }) => centreX(box)), ROW_TOLERANCE * median(leads.map(({ box }) => box.width)));
  if (rows.length === 1) return 'row';
  if (columns.length === 1) return 'column';
  if (isGrid(rows, columns, leads.length)) return 'grid';
  if (isHub(leads)) return 'hub';
  if (isStack(leads)) return 'stack';
  return 'free';
}

function isFlow(seen: Seen, leads: readonly Placed[]): boolean {
  const ids = new Set(leads.map(({ id }) => id));
  const linked = seen.visible.filter(({ id }) => {
    const content = elementOf(seen, id)?.content;
    return content?.kind === 'connector' && ids.has(content.fromId) && ids.has(content.toId);
  });
  return linked.length >= 2;
}

function arrangementOf(seen: Seen, leads: readonly Placed[]): Arrangement {
  const kinds = seen.visible.map(({ id }) => elementOf(seen, id)?.content.kind);
  if (kinds.includes('map')) return 'map';
  if (leads.length <= 1 && seen.visible.some((placed) => isBackdrop(seen, placed))) return 'scene';
  if (leads.length === 0) return 'free';
  if (leads.length === 1) return 'one';
  if (isFlow(seen, leads)) return 'flow';
  return leads.length === 2 ? 'pair' : gridArrangement(leads);
}

function moveInOf(previous: { camera: Camera; ids: string[] } | null, camera: Camera, ids: string[]): MoveIn {
  if (!previous) return 'first';
  const before = previous.camera;
  if (camera.width < ZOOM_IN_RATIO * before.width) return 'zoom-in';
  if (camera.width > ZOOM_OUT_RATIO * before.width) return 'zoom-out';
  const shift = Math.hypot(camera.x + camera.width / 2 - (before.x + before.width / 2), camera.y + camera.height / 2 - (before.y + before.height / 2));
  if (shift > TRAVEL_SHARE * before.width) return 'travel';
  const isSubset = previous.ids.every((id) => ids.includes(id));
  if (isSubset && ids.length > previous.ids.length) return 'grows';
  if (!ids.some((id) => previous.ids.includes(id))) return 'replace';
  return 'changes';
}

/** Key snapshots in story order; one used by several beats is listed at its first use. */
function keySnapshots(project: Project): Snapshot[] {
  const { story } = project;
  const found: Snapshot[] = [];
  for (const sceneId of story.sceneIds) {
    for (const beat of story.scenes[sceneId]?.beats ?? []) {
      const snapshot = story.snapshots.find(({ id }) => id === beat.snapshotId);
      if (snapshot && (snapshot.kind ?? 'key') === 'key' && !found.includes(snapshot)) found.push(snapshot);
    }
  }
  return found;
}

function roleOf(index: number, last: number, width: number, widest: number): FrameRole {
  if (index === 0) return 'opening';
  if (index === last) return 'closing';
  return width < ZOOM_IN_RATIO * widest ? 'detail' : 'overview';
}

/** One entry per key snapshot of the story, in story order. */
export function frameLabels(project: Project): FrameLabels[] {
  const snapshots = keySnapshots(project);
  const views = snapshots.map((snapshot) => {
    const seen = seeSnapshot(project, snapshot);
    return { snapshot, seen, leads: seen.visible.filter((placed) => isLead(seen, placed)) };
  });
  const widest = Math.max(...views.map(({ seen }) => seen.camera.width));
  return views.map(({ snapshot, seen, leads }, index) => {
    const ids = leads.map(({ id }) => id);
    const before = index > 0 ? { camera: views[index - 1].seen.camera, ids: views[index - 1].leads.map(({ id }) => id) } : null;
    return {
      snapshotId: snapshot.id,
      title: snapshot.title ?? '',
      index,
      leadIds: ids,
      count: ids.length,
      arrangement: arrangementOf(seen, leads),
      types: typesOf(seen, leads),
      moveIn: moveInOf(before, seen.camera, ids),
      role: roleOf(index, views.length - 1, seen.camera.width, widest),
    };
  });
}
