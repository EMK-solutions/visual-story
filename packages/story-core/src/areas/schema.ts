import { z } from 'zod';
import { TONE_ROLES, type ToneRole } from '../types';
import { AREA_ROLES, ARRANGEMENTS, DIAGRAM_LINES, DIAGRAMS, type AreaContents, type AreasSpec, type ArrangementName, type DiagramName } from './types';

/**
 * The input form of a picture's `areas` and `contents` (spec v3). Every object is strict, so a typo is a fault.
 * This file imports no `free/` file: `free/moves.ts` imports it.
 */

/** The slot entrances of `free/moves.ts` (`SLOT_ENTRANCES`), written here so that this file needs no `free/` import; a test keeps the two equal. */
export const AREA_SLOT_ENTRANCES = ['grow', 'fade'] as const;

const MOST_LENGTH = 400;
const MOST_OFFSET = 200;
const MOST_CORNERS = 200;
const MOST_INSET = 200;
const MOST_GRID_COLUMNS = 12;
const MOST_SLOTS = 200;
const MOST_TEMPLATE_ROWS = 8;
const MOST_TRACK_COLUMNS = 6;
const MOST_TRACK_ROWS = 8;
const ASPECT = { least: 0.1, most: 20 } as const;
const CENTER_SIZE = { least: 0.1, most: 1 } as const;
/** A free box may reach this little past its area's edge, for rounding. */
const SHARE_SLACK = 1.001;

const toneSchema = z.enum(TONE_ROLES as [ToneRole, ...ToneRole[]]);
const length = z.number().min(0).max(MOST_LENGTH);

const track = z.string().regex(/^(?:auto|\d+(?:\.\d+)?(?:fr|%))$/, 'a track is "auto", a share like "1fr" or a percentage like "25%"');

const gridFields = {
  template: z.union([z.string().min(1), z.array(z.string().min(1)).min(1).max(MOST_TEMPLATE_ROWS)]),
  columns: z.array(track).min(1).max(MOST_TRACK_COLUMNS).optional(),
  rows: z.array(track).min(1).max(MOST_TRACK_ROWS).optional(),
  gap: length.optional(),
  divider: z.boolean().optional(),
};

export const areaGridSchema = z.strictObject(gridFields);

export const areaShowSchema = z.union([
  z.literal(false),
  z.strictObject({
    fill: toneSchema.optional(),
    strength: z.number().min(0).max(1).optional(),
    corners: z.number().min(0).max(MOST_CORNERS).optional(),
  }),
]);

export const areasSchema = z.strictObject({
  ...gridFields,
  margin: length.optional(),
  split: z.record(z.string(), areaGridSchema).optional(),
  roles: z.record(z.string(), z.enum(AREA_ROLES)).optional(),
  show: z.record(z.string(), areaShowSchema).optional(),
});

const share = z.number().min(0).max(1);
const shareBox = z
  .strictObject({ x: share, y: share, width: share, height: share })
  .refine((box) => box.x + box.width <= SHARE_SLACK && box.y + box.height <= SHARE_SLACK, 'a free box lies inside its area: x + width and y + height at most 1');

const freeSchema = z.strictObject({
  free: z.record(z.string().min(1), shareBox).refine((boxes) => Object.keys(boxes).length > 0, 'free places at least one element'),
});

const idList = () => z.array(z.string().min(1)).min(1).refine((ids) => new Set(ids).size === ids.length, 'an id is listed twice');

const common = {
  ids: idList(),
  gap: length.optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  fit: z.enum(['contain', 'fill']).optional(),
};

const LINE_ALIGNS = ['start', 'center', 'end', 'spread'] as const;

const arranged = (name: ArrangementName) => ({ arrange: z.literal(name), ...common });

const ARRANGEMENT_SCHEMAS: Readonly<Record<ArrangementName, z.ZodType>> = {
  center: z.strictObject({
    ...arranged('center'),
    ids: idList().refine((ids) => ids.length <= 1, 'center holds one element; use row, column or grid for more'),
    size: z.number().min(CENTER_SIZE.least).max(CENTER_SIZE.most).optional(),
  }),
  // P4.1b: a row or column spreads over its leaf in equal cells, or packs at one end. P4.3: `inset` keeps it off the leaf's edges.
  row: z.strictObject({ ...arranged('row'), align: z.enum(LINE_ALIGNS).optional(), inset: z.number().min(0).max(MOST_INSET).optional() }),
  column: z.strictObject({ ...arranged('column'), align: z.enum(LINE_ALIGNS).optional(), inset: z.number().min(0).max(MOST_INSET).optional() }),
  grid: z.strictObject({ ...arranged('grid'), columns: z.number().int().min(1).max(MOST_GRID_COLUMNS).optional() }),
  stack: z.strictObject({ ...arranged('stack'), offset: z.number().min(0).max(MOST_OFFSET).optional() }),
  slots: z.strictObject({
    arrange: z.literal('slots'),
    ids: idList(),
    capacity: z.number().int().min(1).max(MOST_SLOTS).optional(),
    count: z.number().int().min(0).optional(),
    columns: z.number().int().min(1).max(MOST_GRID_COLUMNS).optional(),
    aspect: z.union([z.number().min(ASPECT.least).max(ASPECT.most), z.literal('cell')]).optional(),
    order: z.enum(['rows', 'columns']).optional(),
    gap: length.optional(),
    placeholders: z.boolean().optional(),
    placeholderTone: toneSchema.optional(),
    inset: z.number().min(0).max(MOST_INSET).optional(),
    enter: z.enum(AREA_SLOT_ENTRANCES).optional(),
    name: z.string().min(1).optional(),
  }),
};

const implicitSchema = z.strictObject(common);

/** The fields each diagram needs, and those it refuses besides them (P5.1). */
const DIAGRAM_FIELDS: Readonly<Record<DiagramName, { needs: readonly DiagramField[]; refuses: readonly DiagramField[] }>> = {
  flow: { needs: ['ids'], refuses: ['main', 'inputs', 'outputs'] },
  timeline: { needs: ['ids'], refuses: ['main', 'inputs', 'outputs'] },
  cycle: { needs: ['ids'], refuses: ['main', 'inputs', 'outputs'] },
  tree: { needs: ['main', 'ids'], refuses: ['inputs', 'outputs'] },
  hub: { needs: ['main', 'ids'], refuses: ['inputs', 'outputs'] },
  'in-out': { needs: ['main', 'inputs', 'outputs'], refuses: ['ids'] },
};
type DiagramField = 'ids' | 'main' | 'inputs' | 'outputs';
const ID_FIELDS: readonly DiagramField[] = ['main', 'ids', 'inputs', 'outputs'];

const article = (diagram: DiagramName): string => (diagram === 'in-out' ? 'an' : 'a');

/** The text of a diagram's missing fields. */
function needsText(diagram: DiagramName): string {
  if (diagram === 'in-out') return 'an in-out needs "main", "inputs" and "outputs".';
  if (diagram === 'tree' || diagram === 'hub') return `a ${diagram} needs "main" and "ids".`;
  return `a ${diagram} lists its items in "ids".`;
}

/** What the fields of one diagram entry break, beyond their form: missing or refused fields, a `direction` outside a flow or a timeline, an id listed twice. */
function diagramIssues(entry: Readonly<Record<string, unknown>>, diagram: DiagramName): string[] {
  const rule = DIAGRAM_FIELDS[diagram];
  const has = (field: DiagramField): boolean => entry[field] !== undefined;
  const issues: string[] = [];
  if (rule.needs.some((field) => !has(field))) issues.push(needsText(diagram));
  for (const field of rule.refuses.filter(has)) issues.push(`${article(diagram)} ${diagram} has no "${field}".`);
  if (diagram !== 'flow' && diagram !== 'timeline' && entry.direction !== undefined) issues.push('only a flow or a timeline has a "direction".');
  const ids = ID_FIELDS.flatMap((field) => {
    const value = entry[field];
    return typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  });
  const twice = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  issues.push(...twice.map((id) => `"${id}" is listed twice.`));
  return issues;
}

const diagramSchema = z
  .strictObject({
    diagram: z.enum(DIAGRAMS),
    ids: idList().optional(),
    main: z.string().min(1).optional(),
    inputs: idList().optional(),
    outputs: idList().optional(),
    lines: z.enum(DIAGRAM_LINES).optional(),
    direction: z.enum(['across', 'down']).optional(),
    size: z.enum(['small', 'normal', 'large']).optional(),
  })
  .superRefine((entry, context) => {
    for (const message of diagramIssues(entry, entry.diagram)) context.addIssue({ code: 'custom', message });
  });

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

const issueTexts = (issues: readonly z.core.$ZodIssue[], at: string): string[] =>
  issues.map((issue) => `${[at, ...issue.path.map(String)].join('.')}: ${issue.message}`);

/** The `areas` of a picture, or the faults that make it unusable. `where`: `Snapshot "p2"`. */
export function readAreasSpec(value: unknown, where: string): { spec: AreasSpec | null; faults: string[] } {
  if (Array.isArray(value)) return { spec: null, faults: [`${where}: "areas" is the grid of the picture: { "template", … }, not a list.`] };
  const parsed = areasSchema.safeParse(value);
  if (!parsed.success) return { spec: null, faults: issueTexts(parsed.error.issues, `${where}: areas`) };
  // The schema checks the form; the tracks it reads are the strings `AreaTrack` describes.
  return { spec: parsed.data as AreasSpec, faults: [] };
}

/** The schema of one `contents` entry, chosen by its keys so that the messages are about that form; or the fault when there is none. */
function entrySchema(entry: unknown, at: string): z.ZodType | string {
  if (!isRecord(entry)) return implicitSchema;
  if ('free' in entry) return freeSchema;
  if ('diagram' in entry) {
    const name = entry.diagram;
    if (typeof name !== 'string' || !(DIAGRAMS as readonly string[]).includes(name)) return `${at}: "diagram" must be one of ${DIAGRAMS.join(', ')}.`;
    return diagramSchema;
  }
  if (!('arrange' in entry)) return implicitSchema;
  const name = entry.arrange;
  if (typeof name !== 'string' || !(ARRANGEMENTS as readonly string[]).includes(name)) return `${at}: "arrange" must be one of ${ARRANGEMENTS.join(', ')}.`;
  return ARRANGEMENT_SCHEMAS[name as ArrangementName];
}

/** The `contents` of a picture by area name; entries with faults are left out. `null` counts as none. */
export function readContents(value: unknown, where: string): { contents: Record<string, AreaContents>; faults: string[] } {
  if (value === undefined || value === null) return { contents: {}, faults: [] };
  if (!isRecord(value)) return { contents: {}, faults: [`${where}: "contents" is an object of area names.`] };
  const contents: Record<string, AreaContents> = {};
  const faults: string[] = [];
  for (const [name, entry] of Object.entries(value)) {
    const at = `${where}: contents.${name}`;
    const schema = entrySchema(entry, at);
    if (typeof schema === 'string') {
      faults.push(schema);
      continue;
    }
    const parsed = schema.safeParse(entry);
    if (!parsed.success) faults.push(...issueTexts(parsed.error.issues, at));
    // The schema checks the form of the entry it was chosen for.
    else contents[name] = parsed.data as AreaContents;
  }
  return { contents, faults };
}

/** The `slots` entries of a snapshot's `contents`, as raw objects without their area: for `helperElements`, which makes their placeholders before any area is measured. */
export function slotEntriesOf(contents: unknown): Array<Record<string, unknown>> {
  if (!isRecord(contents)) return [];
  return Object.values(contents)
    .filter((entry): entry is Json => isRecord(entry) && entry.arrange === 'slots')
    .map((entry) => Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'arrange')));
}
