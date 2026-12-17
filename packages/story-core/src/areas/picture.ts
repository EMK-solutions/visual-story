import type { Element, ElementState, Frame } from '../types';
import type { Box } from '../verbs/arrange';
import type { KnownSizes } from '../free/arrange';
import { readRenamedField } from '../free/aliases';
import { placeContents } from './contents';
import { withKept } from './continuity';
import { drawnParts, type DrawnParts } from './drawn';
import { contentNeeds } from './needs';
import { areaTree } from './parse';
import { resolveAreas, type ResolvedGrid } from './resolve';
import { readAreasSpec, readContents } from './schema';
import type { AreaContents, AreaShow, ResolvedArea, SnapshotArea } from './types';

/**
 * One picture with areas measured: its areas in the view (or the camera window), the contents in effect
 * (kept ones included, D8), the boxes they give, the backdrops and dividers the engine draws, and the areas
 * as the project stores them (`Snapshot.areas`).
 */

export interface PictureContext {
  elements: readonly Element[];
  sizes: KnownSizes;
  /** `DEMO_FRAME` for free scenes. */
  frame: Frame;
  /** The previous picture with areas in the chain (D9). */
  before?: ResolvedPicture;
  /** What the engine drew for the scene's earlier pictures, by id: a backdrop with another look takes a new id (D12). */
  drawn?: ReadonlyMap<string, Element>;
}

export interface ResolvedPicture {
  id: string;
  areas: ResolvedArea[];
  grids: ResolvedGrid[];
  /** The contents in effect, kept ones included (D8). */
  contents: Readonly<Record<string, AreaContents>>;
  /** The show entries in effect, kept ones included. */
  show: Readonly<Record<string, AreaShow>>;
  /** The leaf each placed element is in. */
  leafOf: ReadonlyMap<string, string>;
  /** Computed boxes of placed elements; `shown` as in `placeContents`. */
  boxes: (shown?: ReadonlySet<string>) => Record<string, Box>;
  slots: Array<Record<string, unknown>>;
  drawn: DrawnParts;
  stored: SnapshotArea[];
  faults: string[];
}

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const entries = (value: unknown): unknown[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const isBox = (value: unknown): value is Box =>
  typeof value === 'object' && value !== null && ['x', 'y', 'width', 'height'].every((key) => typeof (value as Json)[key] === 'number');

/** A picture that could not be measured: only its faults. */
const faulty = (id: string, faults: string[]): ResolvedPicture => ({
  id,
  areas: [],
  grids: [],
  contents: {},
  show: {},
  leafOf: new Map(),
  boxes: () => ({}),
  slots: [],
  drawn: { elements: [], states: {} },
  stored: [],
  faults,
});

const storedArea = (area: ResolvedArea, idsByLeaf: Readonly<Record<string, string[]>>): SnapshotArea => ({
  name: area.name,
  role: area.role,
  level: area.level,
  ...(area.parent === undefined ? {} : { parent: area.parent }),
  box: area.box,
  ...(area.isLeaf ? { ids: idsByLeaf[area.name] ?? [] } : {}),
});

/** Ids the snapshot places with its own `arrange` and `slots`: a kept area leaves them to those. */
function placedOutside(snapshot: Json, where: string): Set<string> {
  const slots = readRenamedField(snapshot, 'slots', where).value;
  const ids = [...entries(snapshot.arrange), ...entries(slots)].flatMap((entry) => (isRecord(entry) && Array.isArray(entry.ids) ? entry.ids : []));
  return new Set(ids.filter((id): id is string => typeof id === 'string'));
}

/** A snapshot's areas and contents measured; null when it has no `areas` (`null` counts as none). With faults, everything but `faults` is empty. */
export function resolvePicture(snapshot: Json, context: PictureContext): ResolvedPicture | null {
  if (snapshot.areas === undefined || snapshot.areas === null) return null;
  const id = String(snapshot.id);
  const where = `Snapshot "${id}"`;
  const read = readAreasSpec(snapshot.areas, where);
  const written = readContents(snapshot.contents, where);
  const built = read.spec === null ? { tree: null, faults: [] } : areaTree(read.spec, where);
  const early = [...read.faults, ...written.faults, ...built.faults];
  if (built.tree === null || early.length > 0) return faulty(id, early);
  const { tree } = built;
  const { frame, elements, sizes } = context;
  const view = isBox(snapshot.camera) ? snapshot.camera : { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const unit = view.width / frame.designWidth;
  const kept = withKept(tree, written.contents, context.before, placedOutside(snapshot, where));
  const needs = contentNeeds({ contents: kept.contents, roles: new Map(Object.entries(tree.roles)), elements, sizes, unit });
  const layout = resolveAreas(tree, view, unit, needs, where);
  const place = (shown?: ReadonlySet<string>) => placeContents({ leaves: layout.areas, contents: kept.contents, elements, sizes, unit, where, ...(shown ? { shown } : {}) });
  const placement = place();
  const drawn = drawnParts(tree, layout, kept.show, unit, context.drawn);
  const names = new Set(elements.map((element) => element.id));
  const reserved = drawn.elements.filter((element) => names.has(element.id)).map((element) => `${where}: "${element.id}" is a name the engine uses for areas; rename the element.`);
  const faults = [...layout.faults, ...placement.faults, ...reserved];
  if (faults.length > 0) return faulty(id, faults);
  return {
    id,
    areas: layout.areas,
    grids: layout.grids,
    contents: kept.contents,
    show: kept.show,
    leafOf: new Map(Object.entries(placement.idsByLeaf).flatMap(([leaf, ids]) => ids.map((each) => [each, leaf] as const))),
    boxes: (shown) => (shown === undefined ? placement.boxes : place(shown).boxes),
    slots: placement.slots,
    drawn,
    stored: layout.areas.map((area) => storedArea(area, placement.idsByLeaf)),
    faults: [],
  };
}

const hasWrittenBox = (state: Partial<ElementState> | undefined): boolean =>
  state !== undefined && ['x', 'y', 'width', 'height'].every((key) => typeof state[key as keyof ElementState] === 'number');

/** D3: a written box (all four numbers) wins; otherwise the computed box, with the written fields beyond the box on top and `opacity` 1 unless written. */
export function withExplicitBoxes(written: Readonly<Record<string, ElementState>>, computed: Readonly<Record<string, Box>>): Record<string, ElementState> {
  return Object.fromEntries(
    Object.entries(computed).map(([id, box]) => {
      const own = written[id] as Partial<ElementState> | undefined;
      const state = hasWrittenBox(own) ? { ...(own as ElementState) } : { ...own, ...box };
      return [id, { ...state, opacity: own?.opacity ?? 1 }];
    }),
  );
}
