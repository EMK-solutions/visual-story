import { isVersionOf } from '../areas/texts';
import type { Element, Project } from '../types';
import { keyVisualSchema, SEEN_OPACITY, type KeyVisual } from './types';

/**
 * The building blocks of a storyboard (TT P4, ADR-011 decision 5): the things it is built from, worked out by code from the
 * answer and the project. Templates with their copies, elements seen in two or more key frames, drawings and icons. The
 * model's `keyVisuals` only give names, roles and an order. Pure and deterministic.
 */

/** The groups of the Review step, in this order. */
export const BLOCK_GROUPS = ['templates', 'recurring', 'drawings'] as const;
export type BlockGroup = (typeof BLOCK_GROUPS)[number];

/** `template:<name>`, the id of a template's block and the target of a note on it. */
export const templateBlockId = (name: string): string => `template:${name}`;
/** `element:<id>`, the id of an element's block and the target of a note on it. */
export const elementBlockId = (id: string): string => `element:${id}`;

/** The element whose close-up stands for a block, and the key frame of that close-up. */
export interface BlockStill {
  elementId: string;
  snapshotId: string;
}

/** One copy of a template. */
export interface BlockCopy {
  /** The copy's id: the element that wrote `use`, or the element whose link has no `part`. */
  elementId: string;
  /** The name of the key visual whose `elementId` is this copy; else the copy's id. */
  name: string;
  /** The role of that key visual; omitted (no key) without one. */
  role?: string;
  /** Key frames the copy or one of its parts is seen in, in story order. */
  frames: string[];
}

interface BlockBase {
  /** `templateBlockId` or `elementBlockId`. */
  id: string;
  group: BlockGroup;
  /** Shown on its tile. */
  name: string;
  /** A key visual's role; omitted (no key) without one. Never set on a template block. */
  role?: string;
  /** Key frames any element of the block is seen in, in story order. Never empty. */
  frames: string[];
  /** What a change to it reaches: `frames`, plus the frames of every element that uses one of the block's own icons (`custom:<name>`, drawn once for the story). What a note on it frees. Story order. */
  reaches: string[];
  /** The elements behind `reaches`: `elementIds` plus every element that uses one of the block's own icons, in `project.story.elements` order. A note on the block frees the key visuals of these. */
  reachElementIds: string[];
  /** Every element of the block, in `project.story.elements` order: a template's copies and everything inside them (by `parentId`, any depth); an element and everything inside it. */
  elementIds: string[];
  /** Null when no element of the block can be drawn alone. */
  still: BlockStill | null;
}

export interface TemplateBlock extends BlockBase {
  kind: 'template';
  group: 'templates';
  /** The template's name in the answer's `templates`. */
  templateId: string;
  /** In `project.story.elements` order. */
  copies: BlockCopy[];
}

export interface ElementBlock extends BlockBase {
  kind: 'element';
  group: 'recurring' | 'drawings';
  elementId: string;
  /** `drawing`: a `drawing`, or an icon whose `icon` starts with `custom:` (the model drew it); `icon`: any other icon; `other`: anything else. */
  shows: 'drawing' | 'icon' | 'other';
}

export type BuildingBlock = TemplateBlock | ElementBlock;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const CUSTOM_ICON = /^custom:(.+)$/;
const NAME_LIMIT = 60;

/** What every rule reads: the project's elements and key frames, and the key visuals that read. */
interface Context {
  project: Project;
  elements: readonly Element[];
  /** Key frames in story order. */
  frameIds: string[];
  visuals: KeyVisual[];
  /** Top-level records of the answer's `elements` by id. */
  written: Map<string, Json>;
}

/** Rule 1: the snapshot of every beat, scenes in order, each once, only those of the project. */
function keyFrameIds(project: Project): string[] {
  const known = new Set(project.story.snapshots.map((snapshot) => snapshot.id));
  const ids = project.story.sceneIds.flatMap((sceneId) => (project.story.scenes[sceneId]?.beats ?? []).map((beat) => beat.snapshotId));
  return [...new Set(ids)].filter((id) => known.has(id));
}

/** Rule 4. */
function readVisuals(answer: Json): KeyVisual[] {
  const list = Array.isArray(answer.keyVisuals) ? answer.keyVisuals : [];
  const kept: KeyVisual[] = [];
  for (const entry of list) {
    const parsed = keyVisualSchema.safeParse(entry);
    if (!parsed.success) continue;
    if (kept.some((visual) => visual.id === parsed.data.id || visual.elementId === parsed.data.elementId)) continue;
    kept.push(parsed.data);
  }
  return kept;
}

/** Rule 8: the top-level records of the answer's `elements` that have a string `id`. */
function writtenRecords(answer: Json): Map<string, Json> {
  const list = Array.isArray(answer.elements) ? answer.elements : [];
  const records = new Map<string, Json>();
  for (const entry of list) if (isRecord(entry) && typeof entry.id === 'string' && !records.has(entry.id)) records.set(entry.id, entry);
  return records;
}

/** Rule 3: the elements inside `rootId` (their `parentId` chain reaches it), any depth; a cycle stops after `elements.length` steps. */
export function insideOf(elements: readonly Element[], rootId: string): Set<string> {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const inside = new Set<string>();
  for (const element of elements) {
    let parent = element.parentId;
    for (let steps = 0; parent !== undefined && steps < elements.length; steps += 1) {
      if (parent === rootId) {
        inside.add(element.id);
        break;
      }
      parent = byId.get(parent)?.parentId;
    }
  }
  return inside;
}

/** Rule 2: the key frames where any of `ids`, or a text version of one, is seen, in story order. */
function framesOf(context: Context, ids: ReadonlySet<string>): string[] {
  const list = [...ids];
  return context.frameIds.filter((frameId) => {
    const snapshot = context.project.story.snapshots.find((one) => one.id === frameId);
    if (snapshot === undefined) return false;
    return Object.entries(snapshot.states).some(([stateId, state]) => state.opacity > SEEN_OPACITY && (ids.has(stateId) || list.some((id) => isVersionOf(stateId, id))));
  });
}

/** Whether the element's own state (not a version) is seen in that key frame. */
function isOwnSeen(context: Context, elementId: string, frameId: string): boolean {
  const state = context.project.story.snapshots.find((one) => one.id === frameId)?.states[elementId];
  return state !== undefined && state.opacity > SEEN_OPACITY;
}

/** Rule 5: the template an element is a copy of, or null. */
function copyOf(context: Context, element: Element): string | null {
  if (element.template !== undefined) return element.template.part === undefined ? element.template.id : null;
  const use = context.written.get(element.id)?.use;
  return typeof use === 'string' ? use : null;
}

/** Rule 11: the names of the `custom:` icons found at any depth of a value. */
function customIcons(value: unknown, found: Set<string> = new Set()): Set<string> {
  if (typeof value === 'string') {
    const name = CUSTOM_ICON.exec(value)?.[1];
    if (name !== undefined) found.add(name);
  } else if (Array.isArray(value)) value.forEach((inner) => customIcons(inner, found));
  else if (isRecord(value)) Object.values(value).forEach((inner) => customIcons(inner, found));
  return found;
}

/** Rule 11: the frames of the block's elements together with those of every element that uses one of the block's own icons. */
function reachOf(context: Context, elementIds: ReadonlySet<string>): { reaches: string[]; reachElementIds: string[] } {
  const icons = new Set<string>();
  for (const element of context.elements) if (elementIds.has(element.id)) customIcons(element.content, icons);
  const users = icons.size === 0 ? [] : context.elements.filter((element) => [...customIcons(element.content)].some((name) => icons.has(name)));
  const all = new Set([...elementIds, ...users.map((element) => element.id)]);
  return { reaches: framesOf(context, all), reachElementIds: context.elements.filter((element) => all.has(element.id)).map((element) => element.id) };
}

/** The name of an element block (rule 10). */
function elementName(context: Context, element: Element): string {
  const visual = context.visuals.find((one) => one.elementId === element.id);
  if (visual !== undefined) return visual.name;
  if (element.content.kind === 'text') {
    const words = element.content.text.trim();
    if (words !== '') return words.length > NAME_LIMIT ? `${words.slice(0, NAME_LIMIT - 1)}…` : words;
  }
  return element.id;
}

const withRole = <T extends object>(item: T, role: string | undefined): T & { role?: string } => (role === undefined ? item : { ...item, role });

function showsOf(element: Element): ElementBlock['shows'] {
  if (element.content.kind === 'drawing') return 'drawing';
  if (element.content.kind === 'icon') return element.content.icon.startsWith('custom:') ? 'drawing' : 'icon';
  return 'other';
}

/** Rule 12 for one element: itself and the first key frame it is seen in. */
function stillOf(context: Context, elementIds: readonly string[], frames: readonly string[]): BlockStill | null {
  for (const elementId of elementIds) {
    const frame = frames.find((frameId) => isOwnSeen(context, elementId, frameId));
    const element = context.elements.find((one) => one.id === elementId);
    if (frame !== undefined && element?.parentId === undefined) return { elementId, snapshotId: frame };
  }
  return null;
}

/** An unordered block with the data its order needs (rule 13). */
interface Ranked {
  block: BuildingBlock;
  rank: number;
  firstElement: number;
}

/** Rules 5 to 7: one block per template that has a copy seen in some key frame. */
function templateBlocks(context: Context): Ranked[] {
  const byTemplate = new Map<string, Element[]>();
  for (const element of context.elements) {
    const name = copyOf(context, element);
    if (name !== null) byTemplate.set(name, [...(byTemplate.get(name) ?? []), element]);
  }
  const ranked: Ranked[] = [];
  for (const [name, copyElements] of byTemplate) {
    const inside = new Set(copyElements.flatMap((copy) => [copy.id, ...insideOf(context.elements, copy.id)]));
    const elementIds = context.elements.filter((element) => inside.has(element.id)).map((element) => element.id);
    const frames = framesOf(context, new Set(elementIds));
    if (frames.length === 0) continue;
    const copies = copyElements.map((copy): BlockCopy => {
      const visual = context.visuals.find((one) => one.elementId === copy.id);
      const own = new Set([copy.id, ...insideOf(context.elements, copy.id)]);
      return withRole({ elementId: copy.id, name: visual?.name ?? copy.id, frames: framesOf(context, own) }, visual?.role);
    });
    const ranks = copyElements.map((copy) => context.visuals.findIndex((one) => one.elementId === copy.id)).filter((index) => index >= 0);
    const block: TemplateBlock = {
      kind: 'template',
      id: templateBlockId(name),
      group: 'templates',
      templateId: name,
      name,
      frames,
      ...reachOf(context, new Set(elementIds)),
      elementIds,
      copies,
      still: stillOf(context, copyElements.map((copy) => copy.id), frames),
    };
    ranked.push({ block, rank: ranks.length > 0 ? Math.min(...ranks) : Number.POSITIVE_INFINITY, firstElement: context.elements.indexOf(copyElements[0] as Element) });
  }
  return ranked;
}

/** Rules 8 to 10: a block for each written element that recurs, or is a drawing or an icon. */
function elementBlocks(context: Context, inTemplate: ReadonlySet<string>): Ranked[] {
  const ranked: Ranked[] = [];
  for (const [id, record] of context.written) {
    const element = context.elements.find((one) => one.id === id);
    if ('use' in record || element === undefined || element.parentId !== undefined || inTemplate.has(id)) continue;
    const elementIds = [id, ...insideOf(context.elements, id)];
    const idSet = new Set(elementIds);
    const frames = framesOf(context, idSet);
    const shows = showsOf(element);
    const group = frames.length >= 2 ? 'recurring' : frames.length === 1 && shows !== 'other' ? 'drawings' : null;
    if (group === null) continue;
    const visual = context.visuals.find((one) => one.elementId === id);
    const block: ElementBlock = withRole(
      {
        kind: 'element' as const,
        id: elementBlockId(id),
        group,
        elementId: id,
        shows,
        name: elementName(context, element),
        frames,
        ...reachOf(context, idSet),
        elementIds: context.elements.filter((one) => idSet.has(one.id)).map((one) => one.id),
        still: stillOf(context, [id], frames),
      },
      visual?.role,
    );
    const rank = context.visuals.findIndex((one) => one.elementId === id);
    ranked.push({ block, rank: rank < 0 ? Number.POSITIVE_INFINITY : rank, firstElement: context.elements.indexOf(element) });
  }
  return ranked;
}

/** Rule 6: copies, what is inside them, and every element with a template link. */
function templateMembers(context: Context): Set<string> {
  const members = new Set<string>();
  for (const element of context.elements) {
    if (element.template !== undefined) members.add(element.id);
    if (copyOf(context, element) !== null) {
      members.add(element.id);
      insideOf(context.elements, element.id).forEach((id) => members.add(id));
    }
  }
  return members;
}

/**
 * The building blocks of an assembled storyboard (TT P4, ADR-011 decision 5). `answer`: the storyboard answer as
 * `parseAnswer` gives it (its `elements`, `templates` and `keyVisuals` are read; anything else is ignored; a value that is
 * not an object reads as `{}`). Templates first, then recurring elements, then drawings and icons. Pure and deterministic;
 * never changes its inputs.
 */
export function buildingBlocks(answer: unknown, project: Project): BuildingBlock[] {
  const record = isRecord(answer) ? answer : {};
  const context: Context = { project, elements: project.story.elements, frameIds: keyFrameIds(project), visuals: readVisuals(record), written: writtenRecords(record) };
  const ranked = [...templateBlocks(context), ...elementBlocks(context, templateMembers(context))];
  const order = (item: Ranked): [number, number, number, number] => [
    BLOCK_GROUPS.indexOf(item.block.group),
    item.rank,
    context.frameIds.indexOf(item.block.frames[0] ?? ''),
    item.firstElement,
  ];
  return ranked
    .sort((a, b) => {
      const [left, right] = [order(a), order(b)];
      const at = left.findIndex((value, index) => value !== right[index]);
      return at < 0 ? 0 : (left[at] as number) < (right[at] as number) ? -1 : 1;
    })
    .map((item) => item.block);
}
