import { canHaveChildren, isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import { cameraOrFrame } from '../camera';
import type { Camera, ElementState, TimingWindow, TransitionEase } from '../types';
import { bounds, center, type Box } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { partId, verbStates } from './children';
import { assertDistinct, exitStates, resolveExit, stillTitle, type ExitFields } from './common';
import { fadeFirst, othersOnScreen, type FadeFirstFields } from './fade-first';

/** Where the parts that leave a composite land. */
export type DecomposeTarget = 'header' | 'rail' | 'center';

/**
 * Take parts out of a composite (a card or a group): the kept parts fly out and
 * grow into a header (or a left rail, or the centre), keeping their arrangement,
 * while the rest of the composite and everything else on screen leaves.
 * `recompose` puts them back.
 */
export interface DecomposeStep extends ExitFields, FadeFirstFields {
  from: string;
  /** Parts by role (`icon`, `title`, `body`) or by child id. */
  keep: string[];
  /** Omitted means `header`. */
  into?: DecomposeTarget;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

/** The composite goes back together where it last stood, with the picture it stood in. */
export interface RecomposeStep {
  into: string;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;
/** The rest leaves first; the kept parts start a little later and land last. */
const EXIT_WINDOW: TimingWindow = { start: 0, end: 0.45 };
const KEPT_WINDOW: TimingWindow = { start: 0.1, end: 1 };

/** Regions of the view the kept parts are fitted into, as shares of it. */
const REGIONS: Record<DecomposeTarget, { x: number; y: number; width: number; height: number }> = {
  header: { x: 0.08, y: 0.06, width: 0.84, height: 0.18 },
  rail: { x: 0.04, y: 0.3, width: 0.3, height: 0.4 },
  center: { x: 0.2, y: 0.3, width: 0.6, height: 0.4 },
};

export function decompose(draft: StoryDraft, step: DecomposeStep): StoryDraft {
  if (step.fadeFirst) {
    // Everything but the composite fades in place first; then its parts come apart.
    if (!isVisible(requireStill(draft, 'decompose'), step.from)) throw new Error(`"decompose": "${step.from}" is not on screen`);
    const title = stillTitle(draft, [step.from], draft.title, step.title);
    return decompose(fadeFirst(draft, othersOnScreen(draft, [step.from]), title), { ...step, fadeFirst: false });
  }
  const still = requireStill(draft, 'decompose');
  const composite = requireElement(draft, step.from);
  if (!canHaveChildren(composite.content)) throw new Error(`"decompose": "${step.from}" is a ${composite.content.kind}, which has no parts`);
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const whole = world[step.from];
  if (!whole || whole.opacity <= VISIBLE) throw new Error(`"decompose": "${step.from}" is not on screen`);
  const keep = step.keep.map((part) => {
    const id = partId(draft.elements, composite, part);
    if (!id) throw new Error(`"decompose": "${part}" is not a part of "${step.from}"`);
    return id;
  });
  assertDistinct(keep, 'decompose');
  const boxes: Record<string, ElementState> = {};
  for (const id of keep) {
    const box = world[id];
    if (!box || box.opacity <= VISIBLE) throw new Error(`"decompose": part "${id}" is not showing`);
    boxes[id] = box;
  }
  const landed = fitBlock(boxes, step.into ?? 'header', still.camera);
  const kept = new Set(keep);
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => !kept.has(id) && box.opacity > VISIBLE && !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const exit = resolveExit(step, { to: 'place', style: 'fade' });
  const gone = exitStates(leaving, still.states, exit, { camera: still.camera, boxOf: (id) => world[id], focus: center(whole) });
  const timing: Record<string, TimingWindow> = {};
  for (const id of leaving) timing[id] = EXIT_WINDOW;
  for (const id of keep) timing[id] = KEPT_WINDOW;
  return commitStill(draft, {
    title: stillTitle(draft, [step.from], draft.title, step.title),
    line: step.line,
    states: { ...still.states, ...gone, ...landed },
    camera: still.camera,
    timing,
    move: { seconds: step.seconds ?? 1.6, ease: step.ease ?? 'settle', path: 'straight' },
  });
}

export function recompose(draft: StoryDraft, step: RecomposeStep): StoryDraft {
  const still = requireStill(draft, 'recompose');
  const composite = requireElement(draft, step.into);
  if (!canHaveChildren(composite.content)) throw new Error(`"recompose": "${step.into}" is a ${composite.content.kind}, which has no parts`);
  const target = [...draft.snapshots]
    .reverse()
    .find((snapshot) => {
      if (snapshot.id === still.snapshotId || snapshot.kind === 'interim') return false;
      const box = resolveWorldStates(draft.elements, snapshot.states)[step.into];
      return box != null && box.opacity > VISIBLE;
    });
  if (!target) throw new Error(`"recompose": "${step.into}" was never on screen`);
  const parts = new Set(draft.elements.filter((element) => element.parentId === step.into).map((element) => element.id));
  const restored: Record<string, ElementState> = {};
  for (const [id, state] of Object.entries(verbStates(draft.elements, target.states))) {
    if (!parts.has(id)) restored[id] = state;
  }
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => box.opacity > VISIBLE && !parts.has(id) && (restored[id]?.opacity ?? 0) <= VISIBLE)
    .filter(([id]) => !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const camera: Camera = cameraOrFrame(draft.frame, target.camera);
  const gone = exitStates(leaving, still.states, { to: 'place', style: 'fade' }, { camera: still.camera, boxOf: (id) => still.states[id] });
  return commitStill(draft, {
    title: step.title ?? target.title,
    line: step.line,
    states: { ...gone, ...restored },
    camera,
    move: { seconds: step.seconds ?? 1.4, ease: step.ease ?? 'settle', path: 'straight' },
  });
}

/**
 * The kept parts scaled together into the target region of the view, so they keep
 * their arrangement: an icon beside its title stays beside it, only larger.
 */
function fitBlock(boxes: Record<string, ElementState>, target: DecomposeTarget, view: Camera): Record<string, ElementState> {
  const block = bounds(Object.values(boxes)) as Box;
  const share = REGIONS[target];
  const region = {
    x: view.x + view.width * share.x,
    y: view.y + view.height * share.y,
    width: view.width * share.width,
    height: view.height * share.height,
  };
  const scale = Math.min(region.width / Math.max(block.width, 1), region.height / Math.max(block.height, 1));
  const width = block.width * scale;
  const height = block.height * scale;
  const left = target === 'rail' ? region.x : region.x + (region.width - width) / 2;
  const top = target === 'header' ? region.y : region.y + (region.height - height) / 2;
  const landed: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(boxes)) {
    landed[id] = {
      x: left + (box.x - block.x) * scale,
      y: top + (box.y - block.y) * scale,
      width: box.width * scale,
      height: box.height * scale,
      opacity: 1,
      detached: true,
    };
  }
  return landed;
}
