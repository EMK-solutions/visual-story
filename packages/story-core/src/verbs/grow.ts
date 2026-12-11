import type { Arrangement, Size } from './arrange';
import { arrangeInside } from './arrange';
import { resolveWorldStates } from '../nesting';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertDistinct, assertOrigin, canShrink, entryBoxes, fitCamera, groupSizes, resolveEnter, revealKind, stageIn, stillTitle, type Area, type EnterFields, type RevealKeys } from './common';
import type { TransitionEase } from '../types';
import { anchorToSide, freeStage, type FreeStage } from './free-space';

/**
 * Members of a group join one per beat. Earlier members slide over to keep the
 * shape centred, so the group grows instead of being replaced.
 */
export interface GrowStep extends EnterFields {
  group: string[];
  /** One line per member, spoken while that member arrives. */
  lines: string[];
  /** One still title per member. Omitted: the member's own title. */
  titles?: string[];
  /** Omitted means `row`. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  area?: Area;
  size?: Size;
  /** An element on screen the members emerge from. Shorthand for `enterFrom`. */
  from?: string;
  /** Which beats are key snapshots. Omitted means `last`: only the full group is key. */
  keys?: RevealKeys;
  seconds?: number;
  ease?: TransitionEase;
}

export function grow(draft: StoryDraft, step: GrowStep): StoryDraft {
  const still = requireStill(draft, 'grow');
  assertDistinct(step.group, 'grow');
  if (step.lines.length !== step.group.length) {
    throw new Error(`"grow" has ${step.group.length} members and ${step.lines.length} lines; give one line per member`);
  }
  const held = step.group.filter((id) => draft.held.has(id));
  if (held.length > 0) {
    if (held.length !== step.group.length) throw new Error('"grow": reveal rows of a list or group in their own step, apart from other elements');
    return revealRows(draft, step);
  }
  for (const id of step.group) {
    requireElement(draft, id);
    if (isVisible(still, id)) throw new Error(`"grow": "${id}" is already on screen; use "reshape" to move it`);
  }
  const enter = resolveEnter({ ...step, enterFrom: step.enterFrom ?? step.from }, { from: 'place', style: 'rise' });
  assertOrigin(still.states, enter.from, 'grow');
  const free: FreeStage = step.area ? { stage: stageIn(still.camera, step.area), side: null } : freeStage(draft, still, step.group);
  let next = draft;
  step.group.forEach((id, index) => {
    const current = requireStill(next, 'grow');
    const members = step.group.slice(0, index + 1);
    const placed = anchorToSide(arrangeInside(members, step.arrange ?? 'row', {
      stage: free.stage,
      sizes: groupSizes(next, members, still.camera, step.size),
      shrink: canShrink(next, members),
    }), free);
    const states = { ...current.states, ...placed };
    const camera = fitCamera(current.camera, Object.values(placed), next.frame, 'grow');
    next = commitStill(next, {
      title: stillTitle(next, [id], next.title, step.titles?.[index]),
      line: step.lines[index] ?? '',
      states,
      camera,
      park: entryBoxes([id], states, enter, { camera, boxOf: (origin) => current.states[origin] }),
      move: { seconds: step.seconds ?? 1, ease: step.ease ?? 'settle', path: 'straight' },
      kind: revealKind(step.keys, index, step.group.length),
    });
  });
  return next;
}

/**
 * Children that wait hidden in their composite (a list's rows) appear in their
 * place, one per beat. The composite must be on screen.
 */
function revealRows(draft: StoryDraft, step: GrowStep): StoryDraft {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  let next = draft;
  step.group.forEach((id, index) => {
    const parentId = requireElement(next, id).parentId;
    const parent = parentId ? world[parentId] : undefined;
    if (!parentId || !parent || parent.opacity <= 0.01) {
      throw new Error(`"grow": "${id}" is a row of "${parentId ?? '?'}"; show "${parentId ?? '?'}" first`);
    }
    const held = new Set(next.held);
    held.delete(id);
    const current = requireStill(next, 'grow');
    next = commitStill(
      { ...next, held },
      {
        title: stillTitle(next, [id], next.title, step.titles?.[index]),
        line: step.lines[index] ?? '',
        states: current.states,
        camera: current.camera,
        move: { seconds: step.seconds ?? 0.8, ease: step.ease ?? 'settle', path: 'straight' },
        kind: revealKind(step.keys, index, step.group.length),
      },
    );
  });
  return next;
}
