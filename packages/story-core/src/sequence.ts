import { measureLayout } from './layout';
import { contentTitle } from './preset';
import {
  DEMO_FRAME,
  SCHEMA_VERSION,
  type Element,
  type ElementState,
  type FrameLayout,
  type Project,
  type SlotContent,
  type Snapshot,
  type Transition,
  type TransitionEase,
  type TransitionPath,
} from './types';

/**
 * A sequence recipe describes a row or a column that grows, and an optional zoom.
 * `compileSequence` turns that description into a Project. Playback reads the project.
 * The recipe itself is not stored on the project.
 */

export interface SequenceSlot {
  id: string;
  content: SlotContent;
  /** Spoken while this slot arrives. Reused on its focus still when `focusLine` is omitted. */
  line: string;
  focusLine?: string;
}

export interface SequenceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SequenceRecipe {
  id: string;
  title: string;
  axis: 'row' | 'column';
  /** Flex box inside the 1920×1080 frame. */
  stage: SequenceBox;
  item: { width: number; height: number };
  gap: number;
  /** `start` keeps earlier slots still. `center` recenters the row or column when a slot joins. */
  justify: 'start' | 'center';
  /** `one-by-one` is a still per prefix. `together` is one still with every slot, then optional focus. */
  reveal: 'one-by-one' | 'together';
  /** `fade` parks a hidden slot on the cell it will occupy. `offstage` parks it outside the stage. */
  entrance: 'fade' | 'offstage';
  /** Pixels beyond the arrival cell. Used when `entrance` is `offstage`. */
  entranceOffset: number;
  holdSeconds: number;
  moveSeconds: number;
  ease: TransitionEase;
  slots: SequenceSlot[];
  /** Heading or plate present on every still. Its line is the opening beat. */
  anchor?: { id: string; content: SlotContent; box: SequenceBox; line: string };
  focus?: {
    box: SequenceBox;
    others: 'dim' | 'hold';
    dimOpacity: number;
    moveSeconds: number;
    holdSeconds: number;
    ease: TransitionEase;
    path: TransitionPath;
  };
}

interface RevealStep {
  kind: 'reveal';
  visibleCount: number;
  snapshotId: string;
  title: string;
  speech: string;
  layout?: FrameLayout;
  states: Record<string, ElementState>;
}

interface FocusStep {
  kind: 'focus';
  snapshotId: string;
  title: string;
  speech: string;
  parentSnapshotId: string;
  states: Record<string, ElementState>;
}

type Step = RevealStep | FocusStep;

export function compileSequence(recipe: SequenceRecipe): Project {
  assertRecipe(recipe);
  const reveals = revealSteps(recipe);
  const overviewId = reveals[reveals.length - 1]?.snapshotId ?? '';
  const steps: Step[] = [...reveals, ...focusSteps(recipe, overviewId, reveals)];
  const elements = storyElements(recipe);
  const snapshots: Snapshot[] = steps.map((step) => ({
    id: step.snapshotId,
    title: step.title,
    ...(step.kind === 'reveal' && step.layout ? { layout: step.layout } : {}),
    ...(step.kind === 'focus' ? { parentSnapshotId: step.parentSnapshotId } : {}),
    states: step.states,
  }));
  const sceneId = `scene-${recipe.id}`;
  const speech = steps.map((step, index) => ({
    id: `seg-${recipe.id}-${index}`,
    text: step.speech,
    durationSeconds: step.kind === 'focus' && recipe.focus ? recipe.focus.holdSeconds : recipe.holdSeconds,
  }));
  const beats = steps.map((step, index) => ({
    id: `beat-${recipe.id}-${index}`,
    snapshotId: step.snapshotId,
    speechSegmentId: speech[index]?.id ?? '',
  }));
  const transitions: Transition[] = steps.slice(1).map((step, index) => {
    const from = steps[index];
    const motion = motionInto(recipe, step);
    return {
      id: `tx-${recipe.id}-${index}`,
      fromSnapshotId: from?.snapshotId ?? '',
      toSnapshotId: step.snapshotId,
      durationSeconds: motion.durationSeconds,
      ease: motion.ease,
      path: motion.path,
    };
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: speech },
    story: {
      id: `story-${recipe.id}`,
      elements,
      snapshots,
      sceneIds: [sceneId],
      scenes: { [sceneId]: { id: sceneId, beats } },
      transitions,
    },
  };
}

function assertRecipe(recipe: SequenceRecipe): void {
  if (recipe.slots.length === 0) throw new Error('Sequence recipe has no slots');
  const ids = new Set<string>();
  if (recipe.anchor) ids.add(recipe.anchor.id);
  for (const slot of recipe.slots) {
    if (ids.has(slot.id)) throw new Error(`Sequence recipe repeats id "${slot.id}"`);
    ids.add(slot.id);
  }
}

function storyElements(recipe: SequenceRecipe): Element[] {
  const elements: Element[] = [];
  if (recipe.anchor) elements.push({ id: recipe.anchor.id, content: recipe.anchor.content });
  const split = cardRatioChanges(recipe);
  for (const slot of recipe.slots) {
    if (split && slot.content.kind === 'icon-label') {
      elements.push(
        { id: pieceId(slot.id, 'plate'), content: { kind: 'plate' }, fit: 'reflow' },
        { id: pieceId(slot.id, 'icon'), content: { kind: 'icon', icon: slot.content.icon } },
        { id: pieceId(slot.id, 'label'), content: { kind: 'text', text: slot.content.label, tone: 'dark' }, fit: 'reflow' },
      );
    } else {
      elements.push({ id: slot.id, content: slot.content });
    }
  }
  return elements;
}

function revealSteps(recipe: SequenceRecipe): RevealStep[] {
  const counts = visibleCounts(recipe);
  const measured = new Map<number, { layout: FrameLayout; states: Record<string, ElementState> }>();
  for (const count of counts) {
    if (count > 0) measured.set(count, measureVisible(recipe, recipe.slots.slice(0, count)));
  }
  return counts.map((count, index) => {
    const layout = measured.get(count);
    const nextCount = counts[index + 1];
    const next = nextCount != null && nextCount > count ? measured.get(nextCount) : undefined;
    const speechSlot = recipe.slots[Math.max(0, count - 1)];
    return {
      kind: 'reveal' as const,
      visibleCount: count,
      snapshotId: `snap-${recipe.id}-reveal-${count}`,
      title: revealTitle(recipe, count),
      speech:
        count === 0
          ? (recipe.anchor?.line ?? '')
          : recipe.reveal === 'together'
            ? (recipe.slots[0]?.line ?? '')
            : (speechSlot?.line ?? ''),
      ...(layout ? { layout: layout.layout } : {}),
      states: applyCardPieces(recipe, revealStates(recipe, count, layout?.states ?? {}, next?.states)),
    };
  });
}

function visibleCounts(recipe: SequenceRecipe): number[] {
  const counts: number[] = [];
  if (recipe.anchor) counts.push(0);
  if (recipe.reveal === 'together') counts.push(recipe.slots.length);
  else for (let count = 1; count <= recipe.slots.length; count += 1) counts.push(count);
  return counts;
}

function measureVisible(
  recipe: SequenceRecipe,
  visible: SequenceSlot[],
): { layout: FrameLayout; states: Record<string, ElementState> } {
  const layout: FrameLayout = {
    display: 'flex',
    box: recipe.stage,
    direction: recipe.axis === 'row' ? 'row' : 'column',
    gap: recipe.gap,
    justify: recipe.justify,
    align: 'center',
    children: visible.map((slot) => ({
      id: slotStateId(recipe, slot),
      width: recipe.item.width,
      height: recipe.item.height,
    })),
  };
  return { layout, states: measureLayout(layout) };
}

function revealStates(
  recipe: SequenceRecipe,
  visibleCount: number,
  measured: Record<string, ElementState>,
  nextMeasured: Record<string, ElementState> | undefined,
): Record<string, ElementState> {
  const states: Record<string, ElementState> = { ...measured };
  if (recipe.anchor) states[recipe.anchor.id] = { ...recipe.anchor.box, opacity: 1 };
  if (!nextMeasured) return states;
  const arrival = recipe.slots[visibleCount];
  const arrivalDest = arrival ? nextMeasured[slotStateId(recipe, arrival)] : undefined;
  if (!arrival || !arrivalDest) return states;
  const park = hide(recipe, arrivalDest);
  for (let index = visibleCount; index < recipe.slots.length; index += 1) {
    const slot = recipe.slots[index];
    if (!slot) continue;
    const key = slotStateId(recipe, slot);
    if (recipe.reveal === 'together') {
      const dest = nextMeasured[key];
      if (dest) states[key] = hide(recipe, dest);
    } else {
      states[key] = park;
    }
  }
  return states;
}

function hide(recipe: SequenceRecipe, dest: ElementState): ElementState {
  const box = { ...dest, opacity: 0 };
  if (recipe.entrance === 'fade') return box;
  if (recipe.axis === 'row') return { ...box, x: box.x + recipe.entranceOffset };
  return { ...box, y: box.y + recipe.entranceOffset };
}

function revealTitle(recipe: SequenceRecipe, visibleCount: number): string {
  if (visibleCount === 0) return titled(recipe.anchor?.content, recipe.title);
  if (recipe.reveal === 'together') return recipe.title;
  return titled(recipe.slots[visibleCount - 1]?.content, recipe.title);
}

function focusSteps(recipe: SequenceRecipe, overviewId: string, reveals: RevealStep[]): FocusStep[] {
  const focus = recipe.focus;
  const full = reveals[reveals.length - 1];
  if (!focus || !full) return [];
  return recipe.slots.map((slot) => ({
    kind: 'focus' as const,
    snapshotId: `snap-${recipe.id}-focus-${slot.id}`,
    title: titled(slot.content, recipe.title),
    speech: slot.focusLine ?? slot.line,
    parentSnapshotId: overviewId,
    states: focusStates(recipe, full.states, slot.id),
  }));
}

function focusStates(
  recipe: SequenceRecipe,
  full: Record<string, ElementState>,
  slotId: string,
): Record<string, ElementState> {
  const focus = recipe.focus;
  const states: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(full)) states[id] = { ...box };
  if (!focus) return states;
  for (const slot of recipe.slots) {
    const key = slotStateId(recipe, slot);
    const current = states[key];
    if (!current) continue;
    if (slot.id === slotId) {
      const split = cardRatioChanges(recipe) && slot.content.kind === 'icon-label';
      states[key] = { ...focus.box, opacity: 1, ...(split ? { selection: 1 } : {}) };
    } else if (focus.others === 'dim') states[key] = { ...current, opacity: focus.dimOpacity };
  }
  return applyCardPieces(recipe, states);
}

function motionInto(
  recipe: SequenceRecipe,
  step: Step,
): { durationSeconds: number; ease: TransitionEase; path: TransitionPath } {
  if (step.kind === 'focus' && recipe.focus) {
    return {
      durationSeconds: recipe.focus.moveSeconds,
      ease: recipe.focus.ease,
      path: recipe.focus.path,
    };
  }
  return { durationSeconds: recipe.moveSeconds, ease: recipe.ease, path: 'straight' };
}

/** A card may scale as one picture only while its aspect stays. A zoom that changes the ratio splits an icon and label into their own boxes. */
function cardRatioChanges(recipe: SequenceRecipe): boolean {
  const focus = recipe.focus;
  if (!focus || recipe.item.height === 0 || focus.box.height === 0) return false;
  const itemRatio = recipe.item.width / recipe.item.height;
  const focusRatio = focus.box.width / focus.box.height;
  const scale = Math.max(itemRatio, focusRatio, 0.001);
  return Math.abs(itemRatio - focusRatio) / scale >= 0.02;
}

function slotStateId(recipe: SequenceRecipe, slot: SequenceSlot): string {
  return cardRatioChanges(recipe) && slot.content.kind === 'icon-label' ? pieceId(slot.id, 'plate') : slot.id;
}

function pieceId(slotId: string, piece: 'plate' | 'icon' | 'label'): string {
  return `${slotId}-${piece}`;
}

function applyCardPieces(recipe: SequenceRecipe, states: Record<string, ElementState>): Record<string, ElementState> {
  if (!cardRatioChanges(recipe)) return states;
  const next = { ...states };
  for (const slot of recipe.slots) {
    if (slot.content.kind !== 'icon-label') continue;
    const plate = next[pieceId(slot.id, 'plate')];
    if (!plate) continue;
    const pieces = layoutCard(plate, slot.content.label);
    next[pieceId(slot.id, 'icon')] = pieces.icon;
    next[pieceId(slot.id, 'label')] = pieces.label;
  }
  return next;
}

function layoutCard(card: ElementState, label: string): { icon: ElementState; label: ElementState } {
  const pad = Math.min(48, Math.max(16, card.height * 0.16));
  const gap = Math.min(36, pad);
  const innerHeight = Math.max(0, card.height - pad * 2);
  const innerWidth = Math.max(0, card.width - pad * 2);
  const iconSize = Math.min(innerHeight, innerWidth * 0.42, 220);
  const marked = card.selection != null && card.selection > 0.001 ? { selection: card.selection } : {};
  const icon: ElementState = {
    x: card.x + pad,
    y: card.y + (card.height - iconSize) / 2,
    width: iconSize,
    height: iconSize,
    opacity: card.opacity,
    ...marked,
  };
  const labelHeight = Math.min(innerHeight, Math.max(iconSize * 0.72, 36));
  const font = labelHeight * 0.52;
  const textWidth = Math.max(iconSize, label.length * font * 0.62);
  const available = Math.max(0, card.x + card.width - pad - (icon.x + iconSize + gap));
  const labelWidth = Math.min(available, textWidth);
  return {
    icon,
    label: {
      x: icon.x + iconSize + gap,
      y: card.y + (card.height - labelHeight) / 2,
      width: labelWidth,
      height: labelHeight,
      opacity: card.opacity,
      ...marked,
    },
  };
}

function titled(content: SlotContent | undefined, fallback: string): string {
  if (!content) return fallback;
  return contentTitle(content) || fallback;
}
