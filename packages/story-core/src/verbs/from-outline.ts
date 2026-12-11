import type { AuthoringOutline, OutlineItem, OutlineSection } from '../authoring-outline';
import type { ScriptElement } from './cards';
import type { ScriptScene, StoryScript, VerbStep } from './script';
import type { StartStep } from './start';

/**
 * The baseline script for an outline, built without a model: one scene per
 * section, one beat per `say` line, every item an `icon-label` card. It always
 * keeps the outline's shape, so an agent can improve it (layouts, sides, tones)
 * and the lab can fall back to it when the agent's script does not play.
 *
 * Per section, the first line opens it and the rest go to the verb its fields pick:
 * - `main` + items: the main card appears (`start`, or `travel` to new space), then `explain`;
 * - `focus` + items: `focus` on the earlier item, then `explain` it;
 * - items only: the first items appear (`start` or `travel`), then `grow` adds one per line;
 * - `hint: zoom` with exactly the lines a zoom needs: `zoom` with `reveal` and `return`.
 * Lines left over become a `zoom` into a child and back, or a `reshape` into a cycle.
 */
export function outlineToScript(outline: AuthoringOutline, id = 'from-outline'): StoryScript {
  const ids = assignIds(outline);
  const elements: ScriptElement[] = [...ids.entries()].map(([, entry]) => element(entry.id, entry.item));
  const idOf = (label: string) => ids.get(label.toLowerCase())?.id ?? label;
  let start: StartStep | null = null;
  const scenes: ScriptScene[] = outline.sections.map((section, index) => {
    const plan = planSection(section, index, idOf, outline.title);
    if (plan.start) start = plan.start;
    if (plan.titleElement && !elements.some((item) => item.id === TITLE_ID)) {
      elements.push({ id: TITLE_ID, content: { kind: 'text', text: outline.title } });
    }
    return { title: section.title, steps: plan.steps };
  });
  return {
    id,
    title: outline.title,
    intent: `Outline: ${outline.title}`,
    elements,
    // Section 1 always opens with `start`, so it is set by now.
    start: start ?? { show: [TITLE_ID], line: outline.title },
    scenes,
  };
}

const TITLE_ID = 'story-title';

interface SectionPlan {
  start?: StartStep;
  steps: VerbStep[];
  /** The plan shows the story title as a text element. */
  titleElement?: boolean;
}

function planSection(section: OutlineSection, index: number, idOf: (label: string) => string, title: string): SectionPlan {
  const lines = section.say;
  const children = section.items.map((item) => idOf(item.label));
  const hub = section.main ? idOf(section.main.label) : section.focus ? idOf(section.focus) : null;
  const first = lines[0] ?? section.title;

  const zoom = zoomPlan(section, index, hub, children);
  if (zoom) return zoom;

  if (section.focus && hub) {
    const opener: VerbStep = {
      verb: 'focus',
      on: hub,
      as: 'header',
      ...(section.hint === 'travel' ? { mode: 'travel' as const } : {}),
      line: first,
      why: 'The section moves on to an item shown before.',
    };
    return { steps: [opener, ...explainSteps(hub, children, lines.slice(1), 'below')] };
  }

  if (section.main && hub) {
    if (lines.length === 1) return openWith([hub, ...children], first, index);
    const opened = openWith([hub], first, index);
    const layout = children.length <= 4 ? 'below' : 'around';
    return { ...opened, steps: [...opened.steps, ...explainSteps(hub, children, lines.slice(1), layout)] };
  }

  return itemsOnly(children, lines, index, title);
}

/** `hint: zoom` when the lines fit a zoom: in and back, after the main card's own line. */
function zoomPlan(section: OutlineSection, index: number, hub: string | null, children: string[]): SectionPlan | null {
  if (section.hint !== 'zoom' || !hub || children.length === 0) return null;
  const lines = section.say;
  const zoom = (line: string, back: string): VerbStep => ({
    verb: 'zoom',
    into: hub,
    reveal: children,
    line,
    return: { line: back },
    why: 'A quick look at the detail of one item, then back.',
  });
  if (section.focus && lines.length === 2) return { steps: [zoom(lines[0] ?? '', lines[1] ?? '')] };
  if (section.main && lines.length === 3) {
    const opened = openWith([hub], lines[0] ?? '', index);
    return { ...opened, steps: [...opened.steps, zoom(lines[1] ?? '', lines[2] ?? '')] };
  }
  return null;
}

/** Section 1 opens with `start`; a later section travels to empty space so the new picture has room. */
function openWith(show: string[], line: string, index: number): SectionPlan {
  if (index === 0) return { start: { show, line }, steps: [] };
  return { steps: [{ verb: 'travel', to: 'right', enter: show, line, why: 'A new part of the story gets its own space.' }] };
}

/** The hub's children, one line each when there are enough lines, else together; extra lines after. */
function explainSteps(hub: string, children: string[], lines: string[], layout: 'below' | 'around'): VerbStep[] {
  if (children.length === 0 || lines.length === 0) return extraSteps(hub, children, lines);
  const base = { verb: 'explain' as const, main: hub, children, layout, why: 'A main item and its parts.' };
  const placement = layout === 'below' ? { mainAt: 'top' as const } : {};
  if (lines.length >= children.length) {
    const explain: VerbStep = { ...base, ...placement, lines: lines.slice(0, children.length) };
    return [explain, ...extraSteps(hub, children, lines.slice(children.length))];
  }
  const together: VerbStep = { ...base, ...placement, together: true, line: lines[0] ?? '' };
  return [together, ...extraSteps(hub, children, lines.slice(1))];
}

function itemsOnly(children: string[], lines: string[], index: number, title: string): SectionPlan {
  const growLines = lines.slice(1);
  // The opener shows the items the remaining lines cannot each introduce.
  const shown = children.slice(0, Math.max(0, children.length - growLines.length));
  const grown = children.slice(shown.length);
  const growing = grown.length > 0 ? [growStep(grown, growLines.slice(0, grown.length))] : [];
  const extras = extraSteps(null, children, growLines.slice(grown.length));
  if (index === 0) {
    const show = shown.length > 0 ? shown : [TITLE_ID];
    return { start: { show, line: lines[0] ?? title }, steps: [...growing, ...extras], titleElement: shown.length === 0 };
  }
  const opener: VerbStep = {
    verb: 'travel',
    to: 'right',
    ...(shown.length > 0 ? { enter: shown } : {}),
    line: lines[0] ?? '',
    why: 'A new part of the story gets its own space.',
  };
  return { steps: [opener, ...growing, ...extras] };
}

function growStep(group: string[], lines: string[]): VerbStep {
  return { verb: 'grow', group, lines, arrange: 'row', why: 'A list, one item per sentence.' };
}

/** Lines the main verb does not use: a zoom into a child and back takes two, a reshape takes one. */
function extraSteps(hub: string | null, children: string[], lines: string[]): VerbStep[] {
  const steps: VerbStep[] = [];
  const targets = children.length > 0 ? children : hub ? [hub] : [];
  let next = 0;
  let index = 0;
  while (index < lines.length) {
    const target = targets[next % Math.max(1, targets.length)];
    if (lines.length - index >= 2 && target) {
      steps.push({ verb: 'zoom', into: target, line: lines[index] ?? '', return: { line: lines[index + 1] ?? '' }, why: 'A closer look, then back.' });
      next += 1;
      index += 2;
    } else {
      steps.push(reshapeStep(hub, children, lines[index] ?? '', steps.filter((step) => step.verb === 'reshape').length));
      index += 1;
    }
  }
  return steps;
}

function reshapeStep(hub: string | null, children: string[], line: string, count: number): VerbStep {
  if (hub && children.length >= 2 && count % 2 === 0) {
    return { verb: 'reshape', group: children, into: 'cycle', around: hub, line, why: 'The parts work together around the main item.' };
  }
  const group = children.length > 0 ? children : hub ? [hub] : [];
  return { verb: 'reshape', group, into: count % 2 === 0 ? 'row' : 'column', line, why: 'The same items, re-formed.' };
}

interface ItemEntry {
  id: string;
  item: OutlineItem;
}

/** One element per distinct item label, in order of first use, with a unique kebab-case id. */
function assignIds(outline: AuthoringOutline): Map<string, ItemEntry> {
  const byLabel = new Map<string, ItemEntry>();
  const taken = new Set<string>([TITLE_ID]);
  for (const section of outline.sections) {
    for (const item of section.main ? [section.main, ...section.items] : section.items) {
      const key = item.label.toLowerCase();
      if (byLabel.has(key)) continue;
      const base = item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
      let id = base;
      for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}-${suffix}`;
      taken.add(id);
      byLabel.set(key, { id, item });
    }
  }
  return byLabel;
}

function element(id: string, item: OutlineItem): ScriptElement {
  return {
    id,
    content: { kind: 'icon-label', icon: item.icon ?? 'lucide:circle', label: item.label },
    ...(item.tone ? { tone: item.tone } : {}),
  };
}
