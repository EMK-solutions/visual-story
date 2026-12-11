import type { Arrangement, Size } from './arrange';
import { arrangeInside } from './arrange';
import { resolveWorldStates } from '../nesting';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type Still, type StoryDraft } from './builder';
import { assertDistinct, assertOrigin, canShrink, entryBoxes, fitCamera, groupSizes, resolveEnter, revealKind, stageIn, stillTitle, type Area, type EnterFields, type RevealKeys } from './common';
import { isStrokeContent } from '../kinds';
import type { Camera, ElementState, Frame, TransitionEase } from '../types';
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
  /**
   * Start on a clear view: in the first beat everything else in view fades out
   * and the view returns to the frame's own scale, so the group gets the whole
   * stage at reading size. For a list that opens a new scene.
   */
  clear?: boolean;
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
  const view = step.clear ? frameScaleView(still.camera, draft.frame) : still.camera;
  const free: FreeStage = step.area || step.clear ? { stage: stageIn(view, step.area), side: null } : freeStage(draft, still, step.group);
  const cleared = step.clear ? clearedStates(draft, still, step.group) : {};
  let next = draft;
  step.group.forEach((id, index) => {
    const current = requireStill(next, 'grow');
    const members = step.group.slice(0, index + 1);
    const placed = anchorToSide(arrangeInside(members, step.arrange ?? 'row', {
      stage: free.stage,
      sizes: groupSizes(next, members, view, step.size),
      shrink: canShrink(next, members),
    }), free);
    const states = { ...current.states, ...(index === 0 ? cleared : {}), ...placed };
    const camera = fitCamera(index === 0 ? view : current.camera, Object.values(placed), next.frame, 'grow');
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

/** A frame-sized view centred where the current one is. */
function frameScaleView(camera: Camera, frame: Frame): Camera {
  const middle = { x: camera.x + camera.width / 2, y: camera.y + camera.height / 2 };
  return { x: middle.x - frame.designWidth / 2, y: middle.y - frame.designHeight / 2, width: frame.designWidth, height: frame.designHeight };
}

/** Every other top-level element on screen, faded out in place. */
function clearedStates(draft: StoryDraft, still: Still, keep: readonly string[]): Record<string, ElementState> {
  const kept = new Set(keep);
  const gone: Record<string, ElementState> = {};
  for (const element of draft.elements) {
    const box = still.states[element.id];
    if (kept.has(element.id) || element.parentId != null || !box || box.opacity <= 0.01) continue;
    if (isStrokeContent(element.content)) continue;
    gone[element.id] = { ...box, opacity: 0 };
  }
  return gone;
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
