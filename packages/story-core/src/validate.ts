import { z } from 'zod';
import { snapshotAreaSchema, storedAreaIssues } from './areas/stored';
import { drawingContentSchema } from './drawing';
import { countryCode } from './maps/marker-country';
import { PHOTO_FILE, PHOTO_FILE_ISSUE } from './maps/photo';
import { RAISE } from './maps/raise';
import { TILT } from './maps/tilt';
import { segmentIdsOf } from './speech';
import { stagingIssues, stagingSchema } from './staging/schema';
import { resolveTimeline } from './timeline';
import { canHaveChildren, isStrokeContent, withCurrentKind } from './kinds';
import { parentOrder } from './nesting';
import { mapIssues } from './validate-maps';
import { VARIANT_NAME } from './look';
import { LINE_HEIGHT_KEYWORDS, NAME_SIZES, SCHEMA_VERSION, TEXT_FITS, TONE_ROLES, type Beat, type Element, type Project, type SlotContent, type Snapshot } from './types';
import { projectVoiceSchema, voiceIssues } from './voice/project-voice';

/**
 * Schema and reference checks for a project document. This is the contract an
 * authoring agent must satisfy: a project that passes plays without throwing.
 */

const finite = z.number().refine(Number.isFinite, 'must be a finite number');
const nonNegative = finite.refine((value) => value >= 0, 'must not be negative');
const id = z.string().min(1);
const tone = z.enum(TONE_ROLES as [string, ...string[]]);
const box = z.object({ x: finite, y: finite, width: nonNegative, height: nonNegative });

const unit = (name: string) => finite.refine((value) => value >= 0 && value <= 1, `${name} must be between 0 and 1`);

const lookBorder = z.object({ width: z.number().min(0).max(40), tone: tone.optional() }).strict();
const lookFill = z.object({ tone: tone.optional(), strength: z.number().min(0).max(1).optional() }).strict();
const lookCorners = z.number().min(0).max(400);
const lookShadow = z.enum(['none', 'soft', 'strong']);
/** What a variant may change (`VariantLook`). */
export const variantLookSchema = z.object({ border: lookBorder.optional(), fill: lookFill.optional(), corners: lookCorners.optional(), shadow: lookShadow.optional() }).strict();
/** One variant (`ElementVariant`). */
export const elementVariantSchema = z.object({ look: variantLookSchema.optional(), tone: tone.optional() }).strict();
const stateLook = variantLookSchema.extend({ variant: z.string().regex(VARIANT_NAME), tone: tone.optional() }).strict();

const elementState = box.extend({
  opacity: unit('opacity'),
  selection: finite.optional(),
  draw: finite.optional(),
  detached: z.boolean().optional(),
  value: finite.optional(),
  typing: z.boolean().optional(),
  counting: z.boolean().optional(),
  countFrom: finite.optional(),
  highlight: unit('highlight').optional(),
  dim: unit('dim').optional(),
  half: z.union([z.literal(1), z.literal(-1)]).optional(),
  tilt: finite.refine((value) => value >= 0 && value <= TILT.most, `tilt must be between 0 and ${TILT.most}`).optional(),
  raise: finite.refine((value) => value >= 0 && value <= RAISE.most, `raise must be between 0 and ${RAISE.most}`).optional(),
  closeUp: z.boolean().optional(),
  look: stateLook.optional(),
});

const point = z.object({ x: finite, y: finite });
const textAlign = z.enum(['left', 'center', 'right']);
const iconShape = z.enum(['circle', 'rounded', 'square', 'outline', 'plain']);

/** `mapIssues` checks the order of the limits. */
const colorScale = z.strictObject({ min: finite, max: finite, breaks: z.array(finite).min(2).max(4), tone: tone.optional() });

const slotContent = z.preprocess(withCurrentKind, z.discriminatedUnion('kind', [
  drawingContentSchema,
  z.object({ kind: z.literal('icon'), icon: id, shape: iconShape.optional() }),
  z.object({
    kind: z.literal('shape'),
    shape: z.enum(['rect', 'rounded', 'circle', 'pill', 'line']),
    label: z.string().optional(),
  }),
  z.object({ kind: z.literal('icon-label'), icon: id, label: z.string() }),
  z.object({ kind: z.literal('detail'), icon: id, title: z.string(), body: z.string() }),
  z.object({
    kind: z.literal('text'),
    text: z.string(),
    tone: z.enum(['dark', 'light']).optional(),
    style: z.enum(['title', 'body', 'caption']).optional(),
    align: textAlign.optional(),
    lines: z.literal(2).optional(),
    lineHeight: z.enum(LINE_HEIGHT_KEYWORDS).optional(),
    fit: z.enum(TEXT_FITS).optional(),
  }),
  z.object({ kind: z.literal('copy'), title: z.string(), body: z.string() }),
  z.object({ kind: z.literal('plate') }),
  z.object({ kind: z.literal('chapter'), icon: id, label: z.string(), title: z.string(), body: z.string() }),
  z.object({
    kind: z.literal('connector'),
    fromId: id,
    toId: id,
    arrow: z.enum(['end', 'none']).optional(),
    flow: z.literal('forward').optional(),
    route: z.enum(['straight', 'elbow']).optional(),
  }),
  z.object({ kind: z.literal('path'), points: z.array(point).min(2) }),
  z.object({ kind: z.literal('lane'), title: z.string() }),
  z.object({
    kind: z.literal('group'),
    titleId: id.optional(),
    layout: z.enum(['column', 'row', 'grid']).optional(),
    iconId: id.optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  z.object({
    kind: z.literal('card'),
    variant: z.enum(['icon-left', 'icon-top', 'icon-title-body', 'title-only', 'stop', 'text']).optional(),
    iconId: id.optional(),
    titleId: id.optional(),
    bodyId: id.optional(),
    flagId: id.optional(),
    captionId: id.optional(),
    numberId: id.optional(),
    dotId: id.optional(),
    flagWidth: z.number().positive().optional(),
    align: textAlign.optional(),
    iconShape: iconShape.optional(),
    surface: z.enum(['card', 'none']).optional(),
    isCaptionOneLine: z.literal(true).optional(),
    isFlagUnder: z.literal(true).optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  z.object({
    kind: z.literal('stat'),
    value: finite,
    label: z.string(),
    prefix: z.string().optional(),
    suffix: z.string().optional(),
    decimals: z.number().int().min(0).max(6).optional(),
    sizedBy: z.literal('box').optional(),
    width: z.number().positive().optional(),
    labelLines: z.literal(2).optional(),
  }),
  z.object({ kind: z.literal('list'), titleId: id.optional(), marker: z.enum(['bullet', 'number', 'none']).optional(), surface: z.literal('none').optional() }),
  z.object({ kind: z.literal('chip'), text: z.string(), icon: id.optional(), sizedBy: z.literal('box').optional() }),
  // Strict: a mistake in the `regions` of a script's inline map must not turn it into a map without them.
  z.strictObject({ kind: z.literal('map'), map: id, scale: colorScale.optional(), raiseHeight: finite.min(RAISE.least).max(RAISE.most).optional() }),
  z.strictObject({ kind: z.literal('map-region'), region: id, value: finite.nullable().optional(), photo: z.string().regex(PHOTO_FILE, PHOTO_FILE_ISSUE).optional(), flag: z.union([z.literal(true), z.literal('close')]).optional(), nameId: id.optional(), figureId: id.optional(), nameSize: z.enum(NAME_SIZES).optional() }),
  z.strictObject({
    kind: z.literal('marker'),
    lon: finite,
    lat: finite,
    size: z.number().positive().optional(),
    labelAt: z.enum(['right', 'left', 'above', 'below']).optional(),
    nameId: id.optional(),
    figureId: id.optional(),
    nameSize: z.enum(NAME_SIZES).optional(),
    country: countryCode.optional(),
  }),
  z.strictObject({
    kind: z.literal('legend'),
    mapId: id,
    title: z.string().optional(),
    prefix: z.string().optional(),
    suffix: z.string().optional(),
    decimals: z.number().int().min(0).max(6).optional(),
    noData: z.string().min(1).optional(),
  }),
]));

export const elementSchema = z.object({
  id,
  content: slotContent,
  focusSnapshotId: id.optional(),
  colorSlot: z.number().int().min(0).optional(),
  fit: z.enum(['scale', 'reflow']).optional(),
  tone: tone.optional(),
  look: z
    .object({
      surface: z.enum(['raised', 'flat', 'glow', 'outline', 'none']).optional(),
      weight: z.enum(['regular', 'bold']).optional(),
      lineWidth: z.number().min(1).max(80).optional(),
      corners: lookCorners.optional(),
      shadow: lookShadow.optional(),
      border: lookBorder.optional(),
      fill: lookFill.optional(),
    })
    .strict()
    .optional(),
  parentId: id.optional(),
  anchor: z.enum(['world', 'view']).optional(),
});

/** The link of a stored element to its template (`TemplateLink`); written by `expandTemplates`, never by a model, so not in `elementSchema`. */
const templateLink = z.object({ id, part: id.optional() }).strict();
const storedElementSchema = elementSchema.extend({ template: templateLink.optional() });

const align = z.enum(['start', 'center', 'end', 'stretch']);
const track = z.union([finite, z.object({ fr: finite })]);

interface LayoutShape {
  display: 'grid' | 'flex';
  children: unknown[];
}

const frameLayout: z.ZodType<LayoutShape> = z.lazy(() =>
  z.object({
    display: z.enum(['grid', 'flex']),
    box: box.optional(),
    columns: z.array(track).optional(),
    rows: z.array(track).optional(),
    direction: z.enum(['row', 'column']).optional(),
    gap: finite.optional(),
    padding: finite.optional(),
    align: align.optional(),
    justify: z.union([align, z.literal('space-between')]).optional(),
    children: z.array(
      z.object({
        id: id.optional(),
        width: finite.optional(),
        height: finite.optional(),
        column: finite.optional(),
        row: finite.optional(),
        columnSpan: finite.optional(),
        rowSpan: finite.optional(),
        align: align.optional(),
        justify: align.optional(),
        layout: frameLayout.optional(),
      }),
    ),
  }),
);

const snapshot = z.object({
  id,
  title: z.string(),
  kind: z.enum(['key', 'interim']).optional(),
  parentSnapshotId: id.optional(),
  layout: frameLayout.optional(),
  states: z.record(z.string(), elementState),
  camera: box.optional(),
  staging: stagingSchema.optional(),
  areas: z.array(snapshotAreaSchema).optional(),
});

const menuChoice = z.object({
  id,
  label: z.string(),
  triggerIds: z.array(id),
  panelIds: z.array(id),
  snapshotId: id.optional(),
  targets: z.record(z.string(), id).optional(),
});

const storyMenu = z.object({
  snapshotId: id,
  defaultChoiceId: id,
  choices: z.array(menuChoice),
  presentation: z.enum(['panels', 'rearrange']).optional(),
  motion: z.enum(['direct', 'return']).optional(),
});

const beat = z.object({ id, snapshotId: id, speechSegmentId: id, moreSegmentIds: z.array(id).min(1).optional() });

const scene = z.object({ id, title: z.string().optional(), beats: z.array(beat), menu: storyMenu.optional() });

const ease = z.enum(['linear', 'arrive', 'settle', 'depart', 'glide']);

const transition = z.object({
  id,
  fromSnapshotId: id,
  toSnapshotId: id,
  durationSeconds: nonNegative,
  ease: ease.optional(),
  path: z.enum(['straight', 'arc']).optional(),
  via: z.array(z.object({ snapshotId: id, durationSeconds: nonNegative })).optional(),
  timing: z
    .record(
      z.string(),
      z
        .object({ start: z.number().min(0).max(1), end: z.number().min(0).max(1), only: z.literal('opacity').optional() })
        .refine((window) => window.start < window.end, { message: 'timing start must be before end' }),
    )
    .optional(),
});

const story = z.object({
  id,
  elements: z.array(storedElementSchema),
  snapshots: z.array(snapshot),
  sceneIds: z.array(id),
  scenes: z.record(z.string(), scene),
  transitions: z.array(transition),
  menu: storyMenu.optional(),
});

const customIcon = z.object({
  viewBox: z.string().regex(/^-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+$/, 'viewBox must be four numbers'),
  paths: z.array(z.string().min(1)).min(1),
  strokeWidth: finite.optional(),
});

export const projectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  frame: z.object({ aspectRatio: z.string().min(1), designWidth: finite, designHeight: finite }),
  story,
  speech: z.object({
    segments: z.array(z.object({ id, text: z.string(), durationSeconds: nonNegative.optional() })),
  }),
  // `font` is any string: an unknown id is not an error; `fontOf` falls back to Inter and `fontIssues` warns.
  theme: z
    .object({ palette: z.partialRecord(tone, z.string().min(1)), background: z.string().regex(/^#[0-9a-f]{6}$/i, 'background must be a colour like #f8fafc').optional(), font: z.string().optional() })
    .optional(),
  assets: z.object({ icons: z.record(z.string(), customIcon).optional() }).optional(),
  voice: projectVoiceSchema.optional(),
});

export type ValidationResult = { ok: true; project: Project } | { ok: false; issues: string[] };

/** Check a parsed document. Issues name the path or the id that is wrong. */
export function validateProject(value: unknown): ValidationResult {
  const parsed = projectSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'project'}: ${issue.message}`),
    };
  }
  // The schema mirrors `Project`; the cast only bridges zod's structural output type.
  const project = parsed.data as Project;
  const issues = referenceIssues(project);
  if (issues.length === 0) {
    try {
      resolveTimeline(project);
      issues.push(...voiceIssues(project));
    } catch (error) {
      issues.push(`timeline: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return issues.length === 0 ? { ok: true, project } : { ok: false, issues };
}

const ICON_REF = /^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$/;
const LEGACY_ICON = /^[a-z][a-z0-9-]*$/;

/** What is wrong with the speech of a beat. `texts`: the words of every segment by its id. */
function beatSpeechIssues(use: Beat, texts: ReadonlyMap<string, string>): string[] {
  const ids = segmentIdsOf(use);
  const uniqueIds = [...new Set(ids)];
  const unknown = uniqueIds.filter((id) => !texts.has(id)).map((id) => `beat "${use.id}": unknown speech segment "${id}"`);
  if (!use.moreSegmentIds) return unknown;
  const repeated = uniqueIds.filter((id) => ids.indexOf(id) !== ids.lastIndexOf(id));
  const silent = uniqueIds.filter((id) => texts.get(id)?.trim() === '');
  return [
    ...unknown,
    ...repeated.map((id) => `beat "${use.id}": speech segment "${id}" is listed twice`),
    ...silent.map((id) => `beat "${use.id}": speech segment "${id}" has no words; a beat with several segments needs words in each`),
  ];
}

function referenceIssues(project: Project): string[] {
  const issues: string[] = [];
  const { story } = project;
  const elementIds = idSet(story.elements, 'element', issues);
  const snapshotIds = idSet(story.snapshots, 'snapshot', issues);
  idSet(project.speech.segments, 'speech segment', issues);
  const texts = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  idSet(story.transitions, 'transition', issues);
  const scenes = story.sceneIds.map((sceneId) => {
    const found = story.scenes[sceneId];
    if (!found) issues.push(`sceneIds: unknown scene "${sceneId}"`);
    else if (found.id !== sceneId) issues.push(`scenes.${sceneId}: id is "${found.id}"`);
    return found;
  });
  idSet(scenes.flatMap((item) => item?.beats ?? []), 'beat', issues);
  const customIcons = project.assets?.icons ?? {};

  for (const item of story.elements) {
    const content: SlotContent = item.content;
    if (content.kind === 'connector') {
      for (const end of [content.fromId, content.toId]) {
        if (!elementIds.has(end)) issues.push(`element "${item.id}": connector end "${end}" is not an element`);
      }
    }
    if ('icon' in content && content.icon != null) iconIssue(item.id, content.icon, customIcons, issues);
    if (item.focusSnapshotId && !snapshotIds.has(item.focusSnapshotId)) {
      issues.push(`element "${item.id}": unknown focus snapshot "${item.focusSnapshotId}"`);
    }
  }
  issues.push(...nestingIssues(story.elements, story.snapshots), ...storedAreaIssues(story.snapshots, elementIds), ...mapIssues(project), ...stagingIssues(project));
  for (const still of story.snapshots) {
    for (const key of Object.keys(still.states)) {
      if (!elementIds.has(key)) issues.push(`snapshot "${still.id}": state for unknown element "${key}"`);
    }
    if (still.parentSnapshotId && !snapshotIds.has(still.parentSnapshotId)) {
      issues.push(`snapshot "${still.id}": unknown parent "${still.parentSnapshotId}"`);
    }
  }
  for (const item of scenes) {
    for (const use of item?.beats ?? []) {
      if (!snapshotIds.has(use.snapshotId)) issues.push(`beat "${use.id}": unknown snapshot "${use.snapshotId}"`);
      issues.push(...beatSpeechIssues(use, texts));
    }
  }
  for (const move of story.transitions) {
    const stops = [move.fromSnapshotId, ...(move.via ?? []).map((via) => via.snapshotId), move.toSnapshotId];
    for (const stop of stops) {
      if (!snapshotIds.has(stop)) issues.push(`transition "${move.id}": unknown snapshot "${stop}"`);
    }
    for (const elementId of Object.keys(move.timing ?? {})) {
      if (!elementIds.has(elementId)) issues.push(`transition "${move.id}": timing for unknown element "${elementId}"`);
    }
  }
  return issues;
}

function nestingIssues(elements: readonly Element[], snapshots: readonly Snapshot[]): string[] {
  const issues: string[] = [];
  const byId = new Map(elements.map((element) => [element.id, element]));
  for (const element of elements) {
    if (element.parentId == null) continue;
    if (element.anchor !== undefined) issues.push(`element "${element.id}": "anchor" is for top-level elements; a child follows its parent`);
    const parent = byId.get(element.parentId);
    if (!parent) {
      issues.push(`element "${element.id}": unknown parent "${element.parentId}"`);
      continue;
    }
    if (!canHaveChildren(parent.content)) {
      issues.push(`element "${element.id}": parent "${parent.id}" is a "${parent.content.kind}", which cannot hold children`);
    }
    if (isStrokeContent(element.content)) {
      issues.push(`element "${element.id}": a ${element.content.kind} cannot be a child`);
    }
  }
  if (issues.length > 0) return issues;
  try {
    parentOrder(elements);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  for (const element of elements) {
    for (const [role, partId] of Object.entries(partIds(element))) {
      if (byId.get(partId)?.parentId !== element.id) {
        issues.push(`element "${element.id}": ${role} "${partId}" is not a child of this ${element.content.kind}`);
      }
    }
    if (element.content.kind === 'connector') {
      const { fromId, toId } = element.content;
      if (isAncestor(byId, fromId, toId) || isAncestor(byId, toId, fromId)) {
        issues.push(`element "${element.id}": a connector cannot join "${fromId}" and "${toId}", one is inside the other`);
      }
    }
  }
  for (const still of snapshots) {
    for (const [id, state] of Object.entries(still.states)) {
      const element = byId.get(id);
      if (!element?.parentId) {
        if (state.detached) issues.push(`snapshot "${still.id}": "${id}" is detached but has no parent`);
        continue;
      }
      if (!state.detached && !still.states[element.parentId]) {
        issues.push(`snapshot "${still.id}": child "${id}" is attached but its parent "${element.parentId}" has no state`);
      }
    }
  }
  return issues;
}

/** The parts a composite names by id: a group's title, a card's icon, title, body and marks. */
function partIds(element: Element): Record<string, string> {
  const { content } = element;
  const parts: Record<string, string> = {};
  if ((content.kind === 'group' || content.kind === 'list') && content.titleId) parts.title = content.titleId;
  if (content.kind === 'group' && content.iconId) parts.icon = content.iconId;
  if (content.kind === 'card') {
    if (content.iconId) parts.icon = content.iconId;
    if (content.titleId) parts.title = content.titleId;
    if (content.bodyId) parts.body = content.bodyId;
    if (content.flagId) parts.flag = content.flagId;
    if (content.captionId) parts.caption = content.captionId;
    if (content.numberId) parts.number = content.numberId;
    if (content.dotId) parts.dot = content.dotId;
  }
  return parts;
}

/** True when `ancestorId` contains `id`, at any depth. */
function isAncestor(byId: ReadonlyMap<string, Element>, ancestorId: string, id: string): boolean {
  let current = byId.get(id)?.parentId;
  for (let depth = 0; current != null && depth < byId.size; depth += 1) {
    if (current === ancestorId) return true;
    current = byId.get(current)?.parentId;
  }
  return false;
}

function iconIssue(elementId: string, icon: string, custom: Record<string, unknown>, issues: string[]): void {
  if (ICON_REF.test(icon)) {
    const [set, name] = icon.split(':');
    if (set === 'custom' && name && !(name in custom)) {
      issues.push(`element "${elementId}": custom icon "${name}" is not in assets.icons`);
    }
    return;
  }
  if (!LEGACY_ICON.test(icon)) issues.push(`element "${elementId}": icon "${icon}" is not "<set>:<name>"`);
}

function idSet(items: ReadonlyArray<{ id: string }>, label: string, issues: string[]): Set<string> {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) issues.push(`${label} id "${item.id}" is repeated`);
    seen.add(item.id);
  }
  return seen;
}
