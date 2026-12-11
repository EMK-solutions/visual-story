import { keySnapshotGroups, storylineOutline } from '../outline';
import { findPattern, PATTERNS, type Pattern, type PatternContext, type PatternDefaults, type PatternField, type PatternOutput } from '../patterns/catalogue';
import { snapshotItems, specLabel, type SpecItem, type SpecKeySnapshot, type SpecLook, type StoryboardSpec } from '../storyboard-spec';
import type { Project } from '../types';
import type { Size } from './arrange';
import { expandCards, type ScriptElement } from './cards';
import { naturalSize } from './children';
import { compileScript, ScriptError, type ScriptScene, type StoryScript, type VerbStep } from './script';
import type { StartStep } from './start';

/**
 * Compiles a storyboard spec into a story script, deterministically: each key
 * snapshot's pattern picks the verbs, code picks every box and move. Each key
 * snapshot of the spec becomes exactly one key snapshot of the story; the steps
 * leading to it are interim snapshots.
 */

export interface CompileSpecOptions {
  id?: string;
  /** Receives `lucide:<name>`. */
  isKnownIcon?: (icon: string) => boolean;
}

export type SpecCompileResult =
  | { ok: true; script: StoryScript; project: Project; issues: [] }
  | { ok: false; script: StoryScript | null; issues: string[] };

const DEFAULT_ICON = 'lucide:circle';

/**
 * How an element looks: a spec look, or one a pattern picks: `emblem` (icon above
 * its label, no card) or `box` (a titled group the `boxes` verb lays out).
 */
type ElementLook = SpecLook | 'emblem' | 'box';

/** Looks that draw the item's icon, so the item needs one. */
const ICON_LOOKS: ReadonlySet<SpecLook> = new Set(['icon', 'icon-top', 'icon-top-circle', 'icon-top-outline', 'icon-bare']);
/** A box with more children than this lays them out in a grid instead of a column. */
const BOX_COLUMN_MAX = 3;

/** An element's natural size, the base for size tokens. */
function specBaseSize(element: ScriptElement): Size {
  const expanded = expandCards([element]);
  const own = expanded.find((item) => item.id === element.id);
  return own ? naturalSize(own, expanded) : { width: 440, height: 140 };
}

/** The pattern context, which the compiler updates key snapshot by key snapshot. */
type SpecContext = { -readonly [Key in keyof PatternContext]: PatternContext[Key] } & { shown: Set<string> };

export function compileStoryboardSpec(spec: StoryboardSpec, options: CompileSpecOptions = {}): SpecCompileResult {
  const issues = shapeIssues(spec);
  const elements = buildElements(spec, options, issues);
  const idOf = (label: string) => elements.ids.get(label.toLowerCase()) ?? label;
  const sizes = new Map(elements.list.map((element) => [element.id, specBaseSize(element)]));
  const context: SpecContext = {
    idOf,
    started: false,
    opensScene: false,
    shown: new Set<string>(),
    baseSize: (id: string): Size => sizes.get(id) ?? { width: 440, height: 140 },
    boxRow: [],
  };
  /** Where each item label first appeared, for "already shown" issues. */
  const firstShown = new Map<string, string>();
  let start: StartStep | null = null;
  const origins: string[][] = [];

  const scenes: ScriptScene[] = spec.scenes.map((scene, sceneIndex) => {
    const steps: VerbStep[] = [];
    const sceneOrigins: string[] = [];
    context.boxRow = [];
    delete context.header;
    scene.snapshots.forEach((snapshot, snapshotIndex) => {
      const label = specLabel(sceneIndex, snapshotIndex);
      if (!findPattern(snapshot.pattern)?.reusesItems) issues.push(...repeatedItems(snapshot, label, firstShown));
      const output = compileSnapshot(snapshot, label, { ...context, opensScene: sceneIndex > 0 && snapshotIndex === 0 }, issues);
      if (output.start) start = output.start;
      steps.push(...output.steps);
      sceneOrigins.push(...output.steps.map(() => `${label} (${snapshot.pattern})`));
      context.started = context.started || output.start !== undefined;
      if (output.boxRow) context.boxRow = output.boxRow;
      if (snapshot.pattern === 'intro' && snapshot.main) context.header = idOf(snapshot.main.label);
      for (const item of snapshotItems(snapshot)) context.shown.add(idOf(item.label));
    });
    origins.push(sceneOrigins);
    return { title: scene.title, steps };
  });

  if (!start) issues.push('1.1: the story opens with an intro key snapshot');
  if (issues.length > 0 || !start) return { ok: false, script: null, issues };
  const script: StoryScript = {
    id: options.id ?? 'from-spec',
    title: spec.title,
    intent: `Storyboard spec: ${spec.title}`,
    elements: elements.list,
    start,
    scenes,
  };
  return compiled(spec, script, origins);
}

/**
 * Items are new in the key snapshot that lists them; only `main` may name an
 * element shown before. A build-up is one key snapshot with every item and one
 * line each, not one key snapshot per added item.
 */
function repeatedItems(snapshot: SpecKeySnapshot, label: string, firstShown: Map<string, string>): string[] {
  const issues: string[] = [];
  for (const item of [...snapshot.items, ...(snapshot.columns ?? []).flat()]) {
    const earlier = firstShown.get(item.label.toLowerCase());
    if (earlier) {
      issues.push(
        `${label} (${snapshot.pattern}): "${item.label}" was already shown in ${earlier}. List items once: to show items appearing one by one, put them all in one key snapshot with reveal one-by-one and one say line each. (To gather items already shown around a new hub, use regroup-circle.)`,
      );
    }
  }
  for (const item of snapshotItems(snapshot)) {
    if (!firstShown.has(item.label.toLowerCase())) firstShown.set(item.label.toLowerCase(), label);
  }
  return issues;
}

/**
 * Fields the pattern does not act on, set to something other than its default.
 * `lines: no` only asks for none, so it passes.
 */
function ignoredFields(snapshot: SpecKeySnapshot, pattern: Pattern): string[] {
  const set: Record<PatternField, unknown> = { size: snapshot.size, reveal: snapshot.reveal, lines: snapshot.lines || undefined, arrange: snapshot.arrange };
  return (Object.keys(set) as PatternField[])
    .filter((field) => set[field] !== undefined && !pattern.reads.includes(field) && set[field] !== pattern.defaults[field as keyof PatternDefaults])
    .map((field) => `"${field}" does nothing in ${pattern.name}; leave it out (the spec cannot express that here)`);
}

function compileSnapshot(snapshot: SpecKeySnapshot, label: string, context: PatternContext, issues: string[]): Omit<PatternOutput, 'issues'> {
  const pattern = findPattern(snapshot.pattern);
  if (!pattern) {
    const known = PATTERNS.filter((item) => item.supported).map((item) => item.name);
    issues.push(`${label}: pattern "${snapshot.pattern || '(none)'}" is not one of ${known.join(', ')}`);
    return { steps: [] };
  }
  if (label === '1.1' && pattern.name !== 'intro') issues.push('1.1: the story opens with an intro key snapshot');
  const output = pattern.compile(snapshot, context);
  issues.push(...[...output.issues, ...ignoredFields(snapshot, pattern)].map((issue) => `${label} (${pattern.name}): ${issue}`));
  const beats = pattern.beats(snapshot);
  if (pattern.supported && snapshot.say.length !== beats) {
    issues.push(`${label} (${pattern.name}): ${snapshot.say.length} say lines; it needs ${beats}: ${pattern.sayRule}`);
  }
  return output;
}

function shapeIssues(spec: StoryboardSpec): string[] {
  const issues: string[] = [];
  if (!spec.title) issues.push('The spec needs a "# title" line');
  if (spec.scenes.length === 0) issues.push('The spec needs at least one "## scene"');
  spec.scenes.forEach((scene, index) => {
    if (scene.snapshots.length === 0) issues.push(`scene ${index + 1} "${scene.title}": add at least one "### Key snapshot"`);
  });
  return issues;
}

interface Elements {
  list: ScriptElement[];
  /** Element id by lower-case label. */
  ids: Map<string, string>;
}

/** One element per distinct label, with the look of the key snapshot that introduces it. */
function buildElements(spec: StoryboardSpec, options: CompileSpecOptions, issues: string[]): Elements {
  const list: ScriptElement[] = [];
  const ids = new Map<string, string>();
  const taken = new Set<string>();
  spec.scenes.forEach((scene, sceneIndex) =>
    scene.snapshots.forEach((snapshot, snapshotIndex) => {
      const label = specLabel(sceneIndex, snapshotIndex);
      const look = snapshot.look ?? findPattern(snapshot.pattern)?.defaults.look ?? 'icon-label';
      if (look === 'box' || look === 'container') issues.push(`${label}: look "${look}" does nothing in a pattern; use text-boxes or text-to-containers`);
      if (look === 'icon-label-left') issues.push(`${label}: look "icon-label-left" is not supported yet (it arrives with KS4); use icon-label`);
      for (const item of snapshotItems(snapshot)) {
        const key = item.label.toLowerCase();
        if (ids.has(key)) continue;
        const id = uniqueId(item.label, taken);
        ids.set(key, id);
        const parentId = parentOf(snapshot, item, ids);
        list.push(...element(id, item, lookOf(snapshot, item, look), taken, parentId));
        if (item.icon && options.isKnownIcon && !options.isKnownIcon(item.icon)) {
          issues.push(`${label}: icon "${item.icon.replace(/^lucide:/, '')}" of "${item.label}" does not exist`);
        }
        if (ICON_LOOKS.has(look) && !item.icon) issues.push(`${label}: "${item.label}" has look ${look} but no icon`);
      }
    }),
  );
  return { list: withBoxLayouts(list), ids };
}

/** A pattern may pick the look of its main element or its items. */
function lookOf(snapshot: SpecKeySnapshot, item: SpecItem, look: SpecLook): ElementLook {
  const pattern = findPattern(snapshot.pattern);
  if (item === snapshot.main) return pattern?.mainLook ?? look;
  return pattern?.itemLook ?? look;
}

/** Items of a pattern that fills its main box are that box's children. */
function parentOf(snapshot: SpecKeySnapshot, item: SpecItem, ids: Map<string, string>): string | undefined {
  if (!findPattern(snapshot.pattern)?.itemsInside || !snapshot.main || item === snapshot.main) return undefined;
  return ids.get(snapshot.main.label.toLowerCase());
}

/** A box lays out a few children in a column, more in a grid. */
function withBoxLayouts(list: ScriptElement[]): ScriptElement[] {
  return list.map((item) => {
    const { content } = item;
    if (content.kind !== 'group') return item;
    const count = list.filter((child) => child.parentId === item.id && child.id !== content.titleId).length;
    return count > BOX_COLUMN_MAX ? { ...item, content: { ...content, layout: 'grid' as const } } : item;
  });
}

function uniqueId(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  let id = base;
  for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}-${suffix}`;
  taken.add(id);
  return id;
}

function element(id: string, item: SpecItem, look: ElementLook, taken: Set<string>, parentId?: string): ScriptElement[] {
  const shared = { ...(item.tone ? { tone: item.tone } : {}), ...(parentId ? { parentId } : {}) };
  if (look === 'box') {
    const titleId = uniqueId(`${id}-title`, taken);
    return [
      { id, content: { kind: 'group', titleId, layout: 'column' }, ...shared },
      { id: titleId, parentId: id, content: { kind: 'text', text: item.label } },
    ];
  }
  if (look === 'emblem') {
    return [{ id, content: { kind: 'card', icon: item.icon ?? DEFAULT_ICON, title: item.label, variant: 'icon-top', surface: 'none' }, ...shared }];
  }
  if (look === 'icon-top' || look === 'icon-top-circle' || look === 'icon-top-outline') {
    const iconShape = look === 'icon-top' ? 'plain' : look === 'icon-top-circle' ? 'circle' : 'outline';
    const content = { kind: 'card', icon: item.icon ?? DEFAULT_ICON, title: item.label, variant: 'icon-top', surface: 'none', iconShape } as const;
    return [{ id, content, ...shared }];
  }
  if (look === 'icon-bare') return [{ id, content: { kind: 'icon', icon: item.icon ?? DEFAULT_ICON, shape: 'plain' }, ...shared }];
  if (look === 'text') return [{ id, content: { kind: 'text', text: item.label }, ...shared }];
  if (look === 'icon') return [{ id, content: { kind: 'icon', icon: item.icon ?? DEFAULT_ICON }, ...shared }];
  return [{ id, content: { kind: 'icon-label', icon: item.icon ?? DEFAULT_ICON, label: item.label }, ...shared }];
}

/** Compiles the script, naming the key snapshot behind any verb error, and checks one key snapshot per spec key snapshot. */
function compiled(spec: StoryboardSpec, script: StoryScript, origins: string[][]): SpecCompileResult {
  let project: Project;
  try {
    project = compileScript(script);
  } catch (error) {
    if (error instanceof ScriptError) return { ok: false, script, issues: error.issues.map((issue) => withOrigin(issue, origins)) };
    // A layout bug must not take the whole request down: report it like any other issue.
    const message = error instanceof Error ? (error.message.split('\n')[0] ?? error.message) : String(error);
    return { ok: false, script, issues: [`the storyboard could not be laid out (${message})`] };
  }
  const outline = storylineOutline(project);
  const issues: string[] = [];
  outline.scenes.forEach((scene, index) => {
    const keys = keySnapshotGroups(scene).length;
    const wanted = spec.scenes[index]?.snapshots.length ?? 0;
    if (keys !== wanted) issues.push(`scene ${index + 1}: compiled to ${keys} key snapshots instead of ${wanted}`);
  });
  return issues.length > 0 ? { ok: false, script, issues } : { ok: true, script, project, issues: [] };
}

function withOrigin(issue: string, origins: string[][]): string {
  if (issue.startsWith('start:')) return `1.1 (intro):${issue.slice('start:'.length)}`;
  const match = /^scenes\.(\d+)\.steps\.(\d+) \([a-z]+\):([\s\S]*)$/.exec(issue);
  const origin = match ? origins[Number(match[1])]?.[Number(match[2])] : undefined;
  return origin && match ? `${origin}:${match[3] ?? ''}` : issue;
}

/** Say lines each key snapshot needs, by scene: the shape a revised spec must keep. */
export function specBeatCounts(spec: StoryboardSpec): number[][] {
  return spec.scenes.map((scene) => scene.snapshots.map((snapshot) => findPattern(snapshot.pattern)?.beats(snapshot) ?? snapshot.say.length));
}
