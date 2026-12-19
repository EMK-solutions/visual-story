import type { PanelPaper } from './panel';

/**
 * Panel types (TM P8, D2): every panel of a spec v3 answer names what it is, and one row of one table sets how large it is
 * in the cell its area gives it, which of its words may make it grow, and its default paper. `sizing` overrides the axes
 * and `paper` the paper; presets and templates combine with any type. One code path reads every row.
 */

export const PANEL_TYPE_NAMES = ['card', 'tile', 'bar', 'note', 'badge', 'generic'] as const;
export type PanelType = (typeof PANEL_TYPE_NAMES)[number];

/**
 * How one axis of a panel is chosen in its cell (D3):
 * - `shape`: as the shape of its units allows;
 * - `fill`: the cell;
 * - `line`: the cell in a spread row, column or grid, else `shape`;
 * - `across`: the cell across a spread line (a row's height, a column's width) or in a grid, else `shape`.
 */
export type AxisRule = 'shape' | 'fill' | 'line' | 'across';

/** Which words make a panel longer than its rule (D5): one-line labels on the width, bodies on the height. */
export interface PanelGrowth {
  width?: 'labels';
  height?: 'bodies';
}

export interface PanelTypeRow {
  width: AxisRule;
  height: AxisRule;
  grows: PanelGrowth;
  paper: PanelPaper;
  /** What the type is for: the guide's column *Use it for*, word for word (a test reads both, TM P8.fix N3). */
  use: string;
}

/** The first set of types, refined from the stored answers (P8 Context): every panel of the 22 fits one of them. */
export const PANEL_TYPES: Readonly<Record<PanelType, PanelTypeRow>> = {
  card: { width: 'line', height: 'across', grows: { height: 'bodies' }, paper: 'dark', use: 'an item among others: an icon with its name, a person, a step, a topic' },
  tile: { width: 'shape', height: 'shape', grows: {}, paper: 'dark', use: 'a number or one key fact' },
  bar: { width: 'fill', height: 'shape', grows: { height: 'bodies' }, paper: 'dark', use: 'a strip across its area: an agenda line, a row of a list read left to right' },
  note: { width: 'line', height: 'shape', grows: { height: 'bodies' }, paper: 'light', use: 'a block of running text, a `body`' },
  badge: { width: 'shape', height: 'shape', grows: { width: 'labels' }, paper: 'dark', use: 'a short tag: a year, a status, one or two words' },
  generic: { width: 'line', height: 'line', grows: {}, paper: 'light', use: 'anything else' },
};

/** The type a panel is drawn as when it writes none and none is required (mixed mode). */
export const DEFAULT_PANEL_TYPE: PanelType = 'generic';

const isPanelType = (value: unknown): value is PanelType => PANEL_TYPE_NAMES.some((name) => name === value);
const typeList = (last: string): string => `${PANEL_TYPE_NAMES.slice(0, -1).join(', ')} ${last} ${PANEL_TYPE_NAMES[PANEL_TYPE_NAMES.length - 1]}`;

/** The names of the types that grow on `axis` for their words, quoted and joined (`"card", "bar" and "note"`), in table order: the faults' advice (TM P8.fix, N2). */
export function growingTypes(axis: 'width' | 'height'): string {
  const names = PANEL_TYPE_NAMES.filter((name) => PANEL_TYPES[name].grows[axis] !== undefined).map((name) => `"${name}"`);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Reads `content.type`: `required` (spec v3) faults a missing type; otherwise a missing type is `generic`. An unknown type is always a fault. */
export function readPanelType(value: unknown, panelId: string, required: boolean): { type: PanelType; faults: string[] } {
  if (isPanelType(value)) return { type: value, faults: [] };
  if (value === undefined) {
    const faults = required ? [`Panel "${panelId}" needs a "type": ${typeList('or')}. Pick what it is (the guide's table of panel types).`] : [];
    return { type: DEFAULT_PANEL_TYPE, faults };
  }
  return { type: DEFAULT_PANEL_TYPE, faults: [`Panel "${panelId}": "type" "${String(value)}" is not a panel type; the types are ${typeList('and')}.`] };
}

/**
 * A picture's `types` (D7): the panels it draws as another type, from that picture on. A name that is no panel, or a value
 * that is no type, is a fault; the rest is read.
 */
export function readPictureTypes(value: unknown, where: string, panels: ReadonlySet<string>): { types: Record<string, PanelType>; faults: string[] } {
  if (value === undefined) return { types: {}, faults: [] };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { types: {}, faults: [`${where}: "types" is an object such as { "audience": "bar" }.`] };
  const types: Record<string, PanelType> = {};
  const faults: string[] = [];
  for (const [id, type] of Object.entries(value)) {
    if (!panels.has(id)) faults.push(`${where}: types names "${id}", which is not a panel.`);
    else if (!isPanelType(type)) faults.push(`${where}: types gives "${id}" the type "${String(type)}"; the types are ${typeList('and')}.`);
    else types[id] = type;
  }
  return { types, faults };
}
