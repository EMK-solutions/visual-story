import type { Box } from '../verbs/arrange';
import type { ArrangedCell } from './arrange';
import type { PanelPlans } from './panel-size';

/**
 * What the advice of one picture's faults knows of its panels (TM P8.fix B2, P8.fix2, P8.fix3): those that could still grow
 * on each axis in the cell it gives them; those it places in a cell at all (the rest it places by their own box: `free`,
 * `slots`, a diagram, a box written in `states`, a parent panel); those a diagram places; and those whose box is wider for
 * its height than their units, so their width follows their cell while their letters follow their height.
 */
export interface PanelRoom {
  width: ReadonlySet<string>;
  height: ReadonlySet<string>;
  cell: ReadonlySet<string>;
  wide: ReadonlySet<string>;
  diagram: ReadonlySet<string>;
}

/** A picture whose panels have no room: none in a cell. */
export const NO_ROOM: PanelRoom = { width: new Set(), height: new Set(), cell: new Set(), wide: new Set(), diagram: new Set() };

/** A panel room as `ExpandedScene.room` stores it. */
export interface StoredRoom {
  width: string[];
  height: string[];
  cell: string[];
  wide: string[];
  diagram: string[];
}

export const storedRoom = (room: PanelRoom): StoredRoom => ({ width: [...room.width], height: [...room.height], cell: [...room.cell], wide: [...room.wide], diagram: [...room.diagram] });

/** `ExpandedScene.room` as the checks read it. */
export const readRoom = (room: StoredRoom): PanelRoom => ({ width: new Set(room.width), height: new Set(room.height), cell: new Set(room.cell), wide: new Set(room.wide), diagram: new Set(room.diagram) });

/** The panels with room in a picture from two placers: its areas and its own `arrange`. */
export const joinedRoom = (a: PanelRoom | undefined, b: PanelRoom): PanelRoom => {
  if (a === undefined) return b;
  const join = (key: keyof PanelRoom): Set<string> => new Set([...a[key], ...b[key]]);
  return { width: join('width'), height: join('height'), cell: join('cell'), wide: join('wide'), diagram: join('diagram') };
};

/** A box this much shorter than its cell (a share of the cell) still has room. */
const ROOM_TOLERANCE = 1e-6;

/**
 * The panels whose box is shorter than their cell on an axis on which their plan does not grow (B2): `hug` would let their
 * words make them longer there. A panel already growing on that axis, or as long as its cell, has no room. `diagram`: the
 * ids a diagram places, by their own box.
 */
export function roomToGrow(cells: Readonly<Record<string, ArrangedCell>>, boxes: Readonly<Record<string, Box>>, plans: PanelPlans, diagram: ReadonlySet<string> = new Set()): PanelRoom {
  const hasRoom = (axis: 'width' | 'height') => (id: string): boolean => {
    const [cell, box, plan] = [cells[id]?.cell, boxes[id], plans.get(id)];
    return cell !== undefined && box !== undefined && plan !== undefined && !plan[axis].grows && box[axis] < cell[axis] * (1 - ROOM_TOLERANCE);
  };
  const ids = Object.keys(cells).filter((id) => plans.has(id) && boxes[id] !== undefined);
  const isWide = (id: string): boolean => {
    const [box, plan] = [boxes[id], plans.get(id)];
    return box !== undefined && plan !== undefined && box.height > 0 && box.width / box.height > (plan.units.width / plan.units.height) * (1 + ROOM_TOLERANCE);
  };
  return { width: new Set(ids.filter(hasRoom('width'))), height: new Set(ids.filter(hasRoom('height'))), cell: new Set(ids), wide: new Set(ids.filter(isWide)), diagram: new Set(diagram) };
}
