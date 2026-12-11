import type { ElementState, TransitionEase } from '../types';
import { center, type Box, type Size } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { compositeLayout, withoutHeld, type BoxRoom } from './children';
import { assertDistinct, entryBoxes, resolveEnter, revealKind, stillTitle, type EnterFields, type RevealKeys } from './common';
import { freeStage } from './free-space';

/**
 * A row of titled boxes (groups), side by side in the free space. Boxes not on
 * screen enter; one box (`fill`) may gain its children, one per beat. Every box
 * is sized by its room (see `BoxRoom`) and the row shares one scale, so when a
 * box grows or a new one enters, the row shrinks to make room instead of the
 * camera pulling back.
 */
export interface BoxesStep extends EnterFields {
  /** The row, left to right. Each is a `group`; those not on screen enter. */
  boxes: string[];
  /** The box that gains children. Omitted: the last box. */
  fill?: string;
  /** Children of `fill` that appear, one per beat. Omitted: none, and the step is one beat. */
  add?: string[];
  /** One line per added child; one line when nothing is added. */
  lines: string[];
  /** The room the row's boxes take from this step on. Omitted: each box keeps its own (`shown` for a new box). */
  room?: BoxRoom;
  /** An element (the snapshot's title) that moves to the top of the view, keeping its size, so the row has the space below it. Ignored when it is not on screen. */
  header?: string;
  /** Where the row sits in the free space. Omitted: `top`, so a growing box grows down. */
  align?: 'top' | 'center';
  /** The row's largest scale, as a share of the boxes' natural size. Omitted: 1. */
  scale?: number;
  /** Which beats are key snapshots. Omitted: only the last. */
  keys?: RevealKeys;
  titles?: string[];
  seconds?: number;
  ease?: TransitionEase;
}

/** Space between boxes, as a share of the stage width. */
const ROW_GAP = 0.04;
/** A header's top edge, as a share of the view height from its top. */
const HEADER_TOP = 0.07;
/** How long a box that enters before its children holds alone. */
const FIRST_HOLD_SECONDS = 0.4;

export function boxes(draft: StoryDraft, step: BoxesStep): StoryDraft {
  const still = requireStill(draft, 'boxes');
  assertDistinct(step.boxes, 'boxes');
  if (step.boxes.length === 0) throw new Error('"boxes" needs at least one box');
  for (const id of step.boxes) {
    if (requireElement(draft, id).content.kind !== 'group') throw new Error(`"boxes": "${id}" is not a group`);
  }
  const fill = step.fill ?? step.boxes.at(-1) ?? '';
  if (!step.boxes.includes(fill)) throw new Error(`"boxes": "${fill}" in "fill" is not in "boxes"`);
  const add = step.add ?? [];
  const beats = Math.max(add.length, 1);
  if (step.lines.length !== beats) throw new Error(`"boxes" adds ${add.length} children and has ${step.lines.length} lines; give ${add.length > 0 ? 'one line per child' : 'one line'}`);
  for (const id of add) {
    if (requireElement(draft, id).parentId !== fill) throw new Error(`"boxes": "${id}" is not a child of "${fill}"`);
  }
  const entering = step.boxes.filter((id) => !isVisible(still, id));
  const rooms = { ...draft.rooms };
  for (const id of step.boxes) rooms[id] = step.room ?? draft.rooms[id] ?? 'shown';
  // Children of the row wait hidden until a step adds them.
  const held = new Set(draft.held);
  for (const id of entering) {
    for (const child of draft.elements) if (child.parentId === id && !isTitleOf(draft, id, child.id)) held.add(child.id);
  }
  let next: StoryDraft = { ...draft, rooms, held };
  // A box that enters with children first shows alone, in a short silent interim snapshot.
  if (entering.length > 0 && add.length > 0) {
    next = beat(next, next, { ...step, lines: [''], titles: [] }, entering, 0, 2, FIRST_HOLD_SECONDS);
  }
  for (let index = 0; index < beats; index += 1) {
    const added = add[index];
    const nowHeld = new Set(next.held);
    if (added) nowHeld.delete(added);
    const enteringNow = index === 0 && add.length === 0 ? entering : [];
    next = beat(next, { ...next, held: nowHeld }, step, enteringNow, index, beats);
  }
  return next;
}

/** One beat: lay the row out for the children shown now and commit it. */
function beat(
  before: StoryDraft,
  draft: StoryDraft,
  step: BoxesStep,
  entering: readonly string[],
  index: number,
  count: number,
  hold?: number,
): StoryDraft {
  const shown = requireStill(before, 'boxes');
  const still = step.header && isVisible(shown, step.header) ? { ...shown, states: { ...shown.states, [step.header]: headerBox(shown.states[step.header] as ElementState, shown.camera) } } : shown;
  const inRow = [...step.boxes, ...step.boxes.flatMap((id) => draft.elements.filter((child) => child.parentId === id).map((child) => child.id))];
  const { stage } = freeStage(draft, still, inRow);
  const zoom = still.camera.width / draft.frame.designWidth;
  const sizes = step.boxes.map((id) => scaled(roomSize(draft, id), zoom));
  const placed = placeRow(step.boxes, sizes, stage, step.scale ?? 1, step.align ?? 'top');
  const states = { ...still.states, ...placed };
  const enter = resolveEnter(step, { from: 'place', style: 'fade' });
  const added = step.add?.[index];
  return commitStill(draft, {
    title: stillTitle(draft, added ? [added] : [step.fill ?? step.boxes.at(-1) ?? ''], draft.title, step.titles?.[index]),
    line: step.lines[index] ?? '',
    ...(hold != null ? { hold } : {}),
    states,
    camera: still.camera,
    park: entering.length > 0 ? entryBoxes([...entering], states, enter, { camera: still.camera, boxOf: (id) => still.states[id] }) : {},
    move: { seconds: step.seconds ?? 1, ease: step.ease ?? 'settle', path: 'straight' },
    kind: revealKind(step.keys, index, count),
  });
}

/** A box's natural size for its room: its title and shown children, or all its children. */
export function roomSize(draft: StoryDraft, id: string): Size {
  const box = requireElement(draft, id);
  const elements = draft.rooms[id] === 'all' ? draft.elements : withoutHeld(box, draft.elements, draft.held);
  return compositeLayout(box, elements).size;
}

/** The row centred across the stage, at one scale (at most `most`) that fits it; tops aligned. */
function placeRow(ids: readonly string[], sizes: readonly Size[], stage: Box, most: number, align: 'top' | 'center'): Record<string, ElementState> {
  const gap = stage.width * ROW_GAP;
  const width = sizes.reduce((sum, size) => sum + size.width, 0) + gap * (ids.length - 1);
  const height = Math.max(...sizes.map((size) => size.height));
  const scale = Math.min(most, (stage.width - gap * (ids.length - 1)) / Math.max(width - gap * (ids.length - 1), 1), stage.height / Math.max(height, 1));
  const rowWidth = (width - gap * (ids.length - 1)) * scale + gap * (ids.length - 1);
  const middle = center(stage);
  const top = align === 'top' ? stage.y : middle.y - (height * scale) / 2;
  const placed: Record<string, ElementState> = {};
  let x = middle.x - rowWidth / 2;
  ids.forEach((id, index) => {
    const size = sizes[index] as Size;
    const boxHeight = size.height * scale;
    const y = align === 'top' ? top : middle.y - boxHeight / 2;
    placed[id] = { x, y, width: size.width * scale, height: boxHeight, opacity: 1 };
    x += size.width * scale + gap;
  });
  return placed;
}

/** The header at the top centre of the view, at its own size. */
function headerBox(box: ElementState, camera: Box): ElementState {
  return { ...box, x: camera.x + (camera.width - box.width) / 2, y: camera.y + camera.height * HEADER_TOP };
}

const scaled = (size: Size, by: number): Size => ({ width: size.width * by, height: size.height * by });

function isTitleOf(draft: StoryDraft, boxId: string, childId: string): boolean {
  const box = requireElement(draft, boxId);
  return box.content.kind === 'group' && box.content.titleId === childId;
}
