import { expect } from 'vitest';
import { resolveWorldStates } from '../nesting';
import type { Element, ElementState, Project, Snapshot, SpeechSegment, Transition } from '../types';
import type { Box } from '../verbs/arrange';
import { startStory, type StoryDraft } from '../verbs/builder';
import { expandCards, type ScriptElement } from '../verbs/cards';
import { itemSpec, type ItemSpec } from '../verbs/place-size';
import type { PlaceForm } from '../verbs/place-types';
import { compileScript, type VerbStep } from '../verbs/script';
import type { StartStep } from '../verbs/start';

/** One icon-label card per id, labelled with the id. */
export function cards(ids: readonly string[]): Element[] {
  return ids.map((id) => ({ id, content: { kind: 'icon-label', icon: 'lucide:box', label: id } }));
}

export const names = (count: number, prefix = 'i'): string[] => Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);

export function draftOf(elements: readonly ScriptElement[]): StoryDraft {
  return startStory({ id: 'test', elements: expandCards(elements) });
}

/** The size, smallest scale and name of each element, in one form. */
export function specsOf(elements: readonly ScriptElement[], form: PlaceForm = 'whole', unit = 1): Record<string, ItemSpec> {
  const draft = draftOf(elements);
  return Object.fromEntries(elements.map((element) => [element.id, itemSpec(draft, element.id, form, unit)]));
}

/** No two boxes share more than a rounding error. */
export function noOverlap(boxes: Readonly<Record<string, Box>>): void {
  const entries = Object.entries(boxes);
  entries.forEach(([a, first], index) => {
    for (const [b, second] of entries.slice(index + 1)) {
      const across = Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
      const down = Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);
      expect(across > 0.01 && down > 0.01, `${a} overlaps ${b}`).toBe(false);
    }
  });
}

export function insideArea(boxes: Readonly<Record<string, Box>>, area: Box): void {
  for (const [id, box] of Object.entries(boxes)) {
    const inside =
      box.x >= area.x - 0.5 && box.y >= area.y - 0.5 && box.x + box.width <= area.x + area.width + 0.5 && box.y + box.height <= area.y + area.height + 0.5;
    expect(inside, `${id} is inside its area`).toBe(true);
  }
}

export const midX = (box: ElementState | undefined): number => (box ? box.x + box.width / 2 : Number.NaN);
export const midY = (box: ElementState | undefined): number => (box ? box.y + box.height / 2 : Number.NaN);

export interface Compiled {
  project: Project;
  snapshots: Snapshot[];
  /** The move into each snapshot but the first. */
  transitions: Transition[];
  segments: SpeechSegment[];
  /** World boxes of one snapshot: -1 is the last. */
  world: (index: number) => Record<string, ElementState>;
  /** Ids that show in one snapshot. */
  visible: (index: number) => string[];
}

/** One scene of steps, compiled. Without `start`, the first step opens the story. */
export function compile(elements: readonly ScriptElement[], steps: readonly VerbStep[], start?: StartStep): Compiled {
  const project = compileScript({ id: 'test', elements, ...(start ? { start } : {}), scenes: [{ title: 'Scene', steps }] });
  const { snapshots, transitions } = project.story;
  const world = (index: number) => resolveWorldStates(project.story.elements, snapshots.at(index)!.states);
  return {
    project,
    snapshots,
    transitions,
    segments: project.speech.segments,
    world,
    visible: (index) => Object.entries(world(index)).filter(([, box]) => box.opacity > 0.01).map(([id]) => id),
  };
}

/** The four numbers of a box. */
/** To a millionth of a pixel: the same picture may add up in another order. */
const exact = (value: number): number => Math.round(value * 1e6) / 1e6;
export const boxOf = (state: ElementState | undefined) => state && { x: exact(state.x), y: exact(state.y), width: exact(state.width), height: exact(state.height) };
