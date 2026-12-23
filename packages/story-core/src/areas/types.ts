import type { ToneRole } from '../types';

/** The roles of an area: what it is for, and so how the engine treats it (`roles.ts`). */
export const AREA_ROLES = ['header', 'main', 'aside', 'nav', 'footer', 'section'] as const;
export type AreaRole = (typeof AREA_ROLES)[number];

/** An area name: lower case, digits, words joined by "-" (`aside-l`, `now`, `q3-plan`). At most 32 characters. */
export const AREA_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export const AREA_LIMITS = {
  /** Levels of areas: the view's split is 1. */
  levels: 3,
  /** Leaf areas in one picture. */
  leaves: 16,
  /** Smallest `%` track. */
  minPercent: 10,
  /** Longest area name. */
  nameLength: 32,
} as const;

/** A grid track: a share of what is left (`"1fr"`), a percentage of the container less its gaps (`"25%"`), or as long as its contents need (`"auto"`). */
export type AreaTrack = 'auto' | `${number}fr` | `${number}%`;

/** How an area (or the view) is split. Lengths are design pixels of the frame, scaled by the view (D4). */
export interface AreaGridSpec {
  /** An area template's name, or rows of names (D7). */
  template: string | string[];
  columns?: AreaTrack[];
  rows?: AreaTrack[];
  /** Space between tracks. Omitted: 40. */
  gap?: number;
  /** A thin line in each column gap, where the areas on its two sides differ. */
  divider?: boolean;
}

/** A backdrop the engine draws behind an area; `false` drops one that would be kept (D8). */
export type AreaShow = false | { fill?: ToneRole; strength?: number; corners?: number };

/** The `areas` field of a picture in spec v3. */
export interface AreasSpec extends AreaGridSpec {
  /** Space between the view's edge and the areas. Omitted: 80. */
  margin?: number;
  /** The grid of an area that is split into areas, by the area's name. */
  split?: Record<string, AreaGridSpec>;
  /** Roles set by hand, by area name. */
  roles?: Record<string, AreaRole>;
  /** Areas that show a backdrop, by name. */
  show?: Record<string, AreaShow>;
}

export const ARRANGEMENTS = ['center', 'row', 'column', 'grid', 'slots', 'stack'] as const;
export type ArrangementName = (typeof ARRANGEMENTS)[number];

/** Elements set out in a leaf area. Without `arrange`: `center` for one element; for more, `row` when the area is wider than high, else `column`. */
export interface ArrangedContents {
  arrange?: ArrangementName;
  ids: string[];
  gap?: number;
  /**
   * `row`, `column`: `spread` (omitted) gives each element an equal cell over the whole leaf; `start`, `center`,
   * `end` pack them at that end, `gap` apart, each at the size it has in its cell (P4.1b). Other arrangements:
   * where an element smaller than its cell stands in it.
   */
  align?: 'start' | 'center' | 'end' | 'spread';
  fit?: 'contain' | 'fill';
  /** `grid`, `slots`. */
  columns?: number;
  /** `center`: share of the area it may fill, 0.1 to 1. Omitted: 1. */
  size?: number;
  /** `stack`: how far each element lies from the one before, down and to the right. Omitted: 24. */
  offset?: number;
  /** `slots`: the fields of the slots helper (P2), without `area`, `in`, `padding`. */
  capacity?: number;
  count?: number;
  aspect?: number | 'cell';
  order?: 'rows' | 'columns';
  placeholders?: boolean;
  placeholderTone?: ToneRole;
  /**
   * `row`, `column`: space kept free inside the leaf on every side, design pixels scaled like `gap` (P4.3);
   * omitted: 0. `slots`: space between each slot and the element in it.
   */
  inset?: number;
  enter?: 'grow' | 'fade';
  name?: string;
}

/** A share of a leaf area, 0 to 1 on each axis. */
export interface ShareBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Boxes the model writes itself, as shares of the leaf area, by element id. */
export interface FreeContents {
  free: Record<string, ShareBox>;
}

/** The diagrams a leaf may hold (P5.1); `diagram.ts` places them with spec v2's geometry. */
export const DIAGRAMS = ['flow', 'timeline', 'tree', 'hub', 'cycle', 'in-out'] as const;
export type DiagramName = (typeof DIAGRAMS)[number];
/** How the lines of a diagram look: straight with a head, straight, elbows, or none. */
export const DIAGRAM_LINES = ['arrows', 'line', 'elbow', 'none'] as const;
export type DiagramLines = (typeof DIAGRAM_LINES)[number];

/** A diagram in a leaf area: its items placed by spec v2's geometry, joined by lines the engine draws. */
export interface DiagramContents {
  diagram: DiagramName;
  /** flow, timeline, cycle: the items in order. tree, hub: the items below or around `main`. Not for in-out. */
  ids?: string[];
  /** tree: the element at the top; hub: the one in the middle; in-out: the one between inputs and outputs. */
  main?: string;
  inputs?: string[];
  outputs?: string[];
  /** Omitted: the diagram's default (F2). */
  lines?: DiagramLines;
  /** flow and timeline. Omitted: across. */
  direction?: 'across' | 'down';
  /** As spec v2's `size`. */
  size?: 'small' | 'normal' | 'large';
}

export type AreaContents = ArrangedContents | FreeContents | DiagramContents;

export const isFreeContents = (contents: AreaContents): contents is FreeContents => 'free' in contents;
export const isDiagramContents = (contents: AreaContents): contents is DiagramContents => 'diagram' in contents;

/** An area measured in the world. */
export interface ResolvedArea {
  name: string;
  role: AreaRole;
  level: 1 | 2 | 3;
  /** The area it lies in; omitted at level 1. */
  parent?: string;
  box: { x: number; y: number; width: number; height: number };
  isLeaf: boolean;
  /** A leaf whose own column (`width`) or row (`height`) is `auto`: its contents' needs set that length (TM P8.fix, X1). Omitted when neither is. */
  auto?: AutoAxes;
}

/** The axes on which an area's length is set by what its contents need (an `auto` track). */
export interface AutoAxes {
  width: boolean;
  height: boolean;
}

/** An area as the project stores it (`Snapshot.areas`). `ids` is present on a leaf (maybe empty) and absent on a split area. */
export interface SnapshotArea {
  name: string;
  role: AreaRole;
  level: 1 | 2 | 3;
  parent?: string;
  box: { x: number; y: number; width: number; height: number };
  ids?: string[];
}
