import { ROLE_FACTS, areaRoleOf } from './roles';
import type { AreaGridSpec, AreaRole, AreaTrack } from './types';

/** Area templates: named, common grids, shorthand for a grid the model could write out (terms.md, *Area templates*). */

export const AREA_TEMPLATE_NAMES = ['main', 'header-main', 'header-main-footer', 'columns', 'header-columns', 'rows', 'aside-main', 'main-aside', 'holy-grail', 'nav-main', 'compare'] as const;
export type AreaTemplateName = (typeof AREA_TEMPLATE_NAMES)[number];

export interface AreaTemplate {
  /** Rows of names. For `columns` and `header-columns`, the grid for the given number of columns (2 to 4). */
  grid: (columnCount: number) => string[];
  /** Number of columns when `columns` is not given; fixed templates ignore the argument of `grid`. */
  columnCount: number;
  /** Whether `columns` may change the number of columns (2 to 4). */
  hasFreeColumns: boolean;
  columns: AreaTrack[] | ((columnCount: number) => AreaTrack[]);
  rows: AreaTrack[];
  divider?: true;
  /** Typical use, from terms.md: the guide's text in P6. */
  use: string;
}

/** How many columns `columns` and `header-columns` may have. */
const FREE_COLUMNS = { least: 2, most: 4, usual: 3 } as const;
const COLUMN_NAMES = ['a', 'b', 'c', 'd'] as const;

const shares = (count: number): AreaTrack[] => Array.from({ length: count }, () => '1fr');
const columnNames = (count: number): string => COLUMN_NAMES.slice(0, count).join(' ');
const across = (name: string, count: number): string => Array.from({ length: count }, () => name).join(' ');

const fixed = (rows: string[], columns: AreaTrack[], rowTracks: AreaTrack[], use: string): AreaTemplate => ({
  grid: () => rows,
  columnCount: columns.length,
  hasFreeColumns: false,
  columns,
  rows: rowTracks,
  use,
});

export const AREA_TEMPLATES: Readonly<Record<AreaTemplateName, AreaTemplate>> = {
  main: fixed(['main'], ['1fr'], ['1fr'], 'One thing, or a free scene inside a frame'),
  'header-main': fixed(['header', 'main'], ['1fr'], ['auto', '1fr'], 'The usual slide. The header may hold more than a title'),
  'header-main-footer': fixed(['header', 'main', 'footer'], ['1fr'], ['auto', '1fr', 'auto'], 'A slide with a source line'),
  columns: {
    grid: (count) => [columnNames(count)],
    columnCount: FREE_COLUMNS.usual,
    hasFreeColumns: true,
    columns: shares,
    rows: ['1fr'],
    use: 'Now, next, later',
  },
  'header-columns': {
    grid: (count) => [across('header', count), columnNames(count)],
    columnCount: FREE_COLUMNS.usual,
    hasFreeColumns: true,
    columns: shares,
    rows: ['auto', '1fr'],
    use: 'The same under a header',
  },
  rows: fixed(['top', 'bottom'], ['1fr'], ['1fr', '1fr'], 'A picture over its numbers'),
  'aside-main': fixed(['aside main'], ['25%', '1fr'], ['1fr'], 'A topic on the left, its details on the right'),
  'main-aside': fixed(['main aside'], ['1fr', '25%'], ['1fr'], 'The same, mirrored'),
  'holy-grail': fixed(['header header header', 'aside-l main aside-r', 'footer footer footer'], ['20%', '1fr', '20%'], ['auto', '1fr', 'auto'], 'Two narrow columns around a wide one (a web term)'),
  'nav-main': fixed(['nav main'], ['22%', '1fr'], ['1fr'], 'An agenda that stays, with the current topic beside it'),
  compare: { ...fixed(['header header', 'before after'], ['1fr', '1fr'], ['auto', '1fr'], 'Before and after, old and new'), divider: true },
};

const isTemplateName = (value: string): value is AreaTemplateName => (AREA_TEMPLATE_NAMES as readonly string[]).includes(value);
const words = (row: string): string[] => row.trim().split(/\s+/).filter((word) => word.length > 0);

export interface ExpandedGrid {
  rows: string[][];
  columns: AreaTrack[];
  rowTracks: AreaTrack[];
  divider: boolean;
  template?: AreaTemplateName;
  faults: string[];
}

const EMPTY: Omit<ExpandedGrid, 'faults'> = { rows: [], columns: [], rowTracks: [], divider: false };

/** D6: the track of a line whose named cells all have the same default for their role; else `1fr`. */
function defaultTrack(names: readonly string[], roles: Readonly<Record<string, AreaRole>> | undefined, pick: (role: AreaRole) => AreaTrack | undefined): AreaTrack {
  const named = names.filter((name) => name !== '.');
  const tracks = named.map((name) => pick(areaRoleOf(name, roles)));
  const first = tracks[0];
  return first !== undefined && tracks.every((track) => track === first) ? first : '1fr';
}

/** D6: tracks by role for a grid that gives none. */
export function defaultTracks(rows: readonly (readonly string[])[], roles: Readonly<Record<string, AreaRole>> | undefined): { columns: AreaTrack[]; rows: AreaTrack[] } {
  const columnCount = rows[0]?.length ?? 0;
  const columns = Array.from({ length: columnCount }, (_, column) => defaultTrack(rows.map((row) => row[column] ?? '.'), roles, (role) => ROLE_FACTS[role].defaultColumn));
  return { columns, rows: rows.map((row) => defaultTrack(row, roles, (role) => ROLE_FACTS[role].defaultRow)) };
}

/** The template of a grid spec: a known name, rows written as one string (D7) or as an array; or the fault. */
function templateOf(spec: AreaGridSpec, where: string): { rows: string[][]; template?: AreaTemplateName; fault?: string; count?: number } {
  const value = spec.template;
  if (Array.isArray(value)) return { rows: value.map(words) };
  if (isTemplateName(value)) {
    const template = AREA_TEMPLATES[value];
    const count = template.hasFreeColumns ? (spec.columns?.length ?? template.columnCount) : template.columnCount;
    if (template.hasFreeColumns && (count < FREE_COLUMNS.least || count > FREE_COLUMNS.most)) {
      return { rows: [], fault: `${where}: the template "${value}" has ${FREE_COLUMNS.least} to ${FREE_COLUMNS.most} columns; "columns" lists ${count}.` };
    }
    return { rows: template.grid(count).map(words), template: value, count };
  }
  if (/[\s/]/.test(value)) return { rows: value.split('/').map(words) };
  return { rows: [], fault: `${where}: "${value}" is not an area template (${AREA_TEMPLATE_NAMES.join(', ')}). For a grid of one area write ["${value}"].` };
}

/** A grid spec with its template expanded: rows of names and the tracks (given, from the template, or by role, D6). */
export function gridOf(spec: AreaGridSpec, roles: Readonly<Record<string, AreaRole>> | undefined, where: string): ExpandedGrid {
  const { rows, template, fault, count } = templateOf(spec, where);
  if (fault !== undefined) return { ...EMPTY, faults: [fault] };
  const known = template === undefined ? undefined : AREA_TEMPLATES[template];
  const byRole = defaultTracks(rows, roles);
  const templateColumns = known === undefined ? undefined : typeof known.columns === 'function' ? known.columns(count ?? known.columnCount) : known.columns;
  const columns = spec.columns ?? templateColumns ?? byRole.columns;
  const rowTracks = spec.rows ?? known?.rows ?? byRole.rows;
  const columnCount = rows[0]?.length ?? 0;
  const faults: string[] = [];
  if (spec.columns !== undefined && spec.columns.length !== columnCount) faults.push(`${where}: the grid has ${columnCount} columns; "columns" lists ${spec.columns.length}.`);
  if (spec.rows !== undefined && spec.rows.length !== rows.length) faults.push(`${where}: the grid has ${rows.length} rows; "rows" lists ${spec.rows.length}.`);
  const divider = spec.divider ?? known?.divider ?? false;
  return { rows, columns, rowTracks, divider, ...(template === undefined ? {} : { template }), faults };
}
