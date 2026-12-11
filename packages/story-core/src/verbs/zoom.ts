import { isStrokeContent } from '../kinds';
import { MAX_ZOOM_PER_MOVE, arrangeBoxes, arrangeInside, bounds, center, type Arrangement, type Box, type Size } from './arrange';
import { commitStill, isVisible, requireElement, requireStill, returnTo, type Still, type StoryDraft } from './builder';
import { assertDistinct, assertOrigin, assertZoom, canShrink, entryBoxes, groupSizes, resolveEnter, stillTitle, type EnterFields } from './common';
import type { Camera, ElementState, Frame } from '../types';
import { fadeFirst, othersOnScreen, type FadeFirstFields } from './fade-first';

/**
 * The camera zooms into one element. Nothing is re-laid: the element keeps its
 * box. Detail can appear inside the view once the camera lands, and the audience
 * can be brought back to the picture they left. Formerly named `drill`.
 *
 * Compare `focus`, which moves the element itself (to a header or rail) and
 * clears the rest, to start the next topic.
 */
export interface ZoomStep extends EnterFields, FadeFirstFields {
  into: string;
  /** Detail shown inside the zoomed view, below the element. Enters with `enterFrom` / `enterStyle` (default: fade in place). */
  reveal?: string[];
  /** Omitted means `row`. */
  arrange?: Exclude<Arrangement, 'cycle'>;
  size?: Size;
  line: string;
  title?: string;
  seconds?: number;
  /** Go back to the still before the drill, with a new line. Reuses that snapshot. */
  return?: { line: string; seconds?: number };
}

/** Room around a drilled element with no detail, as a share of its larger side. */
const FOCUS_PADDING = 0.6;
/** A large element (a box) gets this little room, so zooming into it never pulls the camera back. */
const TIGHT_PADDING = 0.1;
/** With detail, the view is this many element-widths wide and element-heights tall. */
const DETAIL_WIDTH = 3;
const DETAIL_HEIGHT = 3.4;
const DETAIL_SECONDS = 0.7;
/** Space above the element, below the detail, and at the sides, as shares of the view. */
const DETAIL_MARGIN_TOP = 0.1;
const DETAIL_MARGIN_BOTTOM = 0.08;
const DETAIL_MARGIN_X = 0.08;
/** Detail starts this many element-heights below the element's top. */
const DETAIL_GAP = 1.25;

export function zoom(start: StoryDraft, step: ZoomStep, verb = 'zoom'): StoryDraft {
  const overview = requireStill(start, verb);
  requireElement(start, step.into);
  if (!isVisible(overview, step.into)) throw new Error(`"${verb}": "${step.into}" is not on screen`);
  // The overview the zoom leaves (and `return` comes back to) is the picture before any fade.
  const overviewId = overview.snapshotId;
  const draft = step.fadeFirst
    ? fadeFirst(start, othersOnScreen(start, [step.into]), stillTitle(start, [step.into], start.title, step.title))
    : start;
  const still = requireStill(draft, verb);
  const target = still.states[step.into] as ElementState;
  const reveal = step.reveal ?? [];
  if (reveal.length > 0) assertDistinct(reveal, verb);
  for (const id of reveal) {
    requireElement(draft, id);
    if (isVisible(still, id)) throw new Error(`"${verb}": "${id}" is already on screen`);
  }
  const enter = resolveEnter(step, { from: 'place', style: 'fade' });
  assertOrigin(still.states, enter.from, verb);
  const close = zoomWindow(target, still.camera, draft.frame, reveal.length > 0);
  const sizes = groupSizes(draft, reveal, close, step.size);
  const block = reveal.length > 0 ? bounds(Object.values(arrangeBoxes(reveal, step.arrange ?? 'row', { stage: close, sizes }))) : null;
  const window = assertZoom(still.camera, zoomWindow(target, still.camera, draft.frame, reveal.length > 0, block ?? undefined), verb);
  const title = stillTitle(draft, [step.into], draft.title, step.title);
  const seconds = step.seconds ?? 1.4;
  let next: StoryDraft;
  if (reveal.length === 0) {
    next = commitStill(draft, {
      title,
      line: step.line,
      states: still.states,
      camera: window,
      parentSnapshotId: overviewId,
      move: { seconds, ease: 'settle', path: 'straight' },
    });
  } else {
    const placed = arrangeInside(reveal, step.arrange ?? 'row', {
      stage: detailStage(target, window),
      sizes,
      shrink: canShrink(draft, reveal),
    });
    // Entry boxes go on the landing still: the detail starts there once the camera has arrived.
    const named = step.enterFrom != null || step.enterStyle != null || step.entrance != null;
    const park = named ? entryBoxes(reveal, placed, enter, { camera: window, boxOf: (id) => still.states[id] }) : {};
    next = commitStill(draft, {
      title,
      line: step.line,
      states: { ...hideNeighbours(draft, still, step.into, window), ...placed },
      camera: window,
      parentSnapshotId: overviewId,
      via: { title: `${title} · landing`, states: { ...still.states, ...park }, camera: window, seconds },
      move: { seconds: DETAIL_SECONDS, ease: 'settle', path: 'straight' },
    });
  }
  if (!step.return) return next;
  return returnTo(next, overviewId, step.return.line, {
    seconds: step.return.seconds ?? seconds,
    ease: 'settle',
    path: 'straight',
  });
}

/** Legacy name of `zoom`. Scripts may still say `drill`. */
export type DrillStep = ZoomStep;

export function drill(draft: StoryDraft, step: DrillStep): StoryDraft {
  return zoom(draft, step, 'drill');
}

/**
 * A 16:9 window on the element: padded around it, or tall and wide enough for
 * the `detail` block below it. Never more than 4× closer than the view it leaves.
 */
export function zoomWindow(target: Box, from: Camera, frame: Frame, withDetail: boolean, detail?: Size): Camera {
  const aspect = frame.designWidth / frame.designHeight;
  const side = Math.max(target.width, target.height);
  const roomy = Math.max(target.width + side * FOCUS_PADDING * 2, (target.height + side * FOCUS_PADDING * 2) * aspect);
  const pad = side * (!withDetail && roomy > from.width ? TIGHT_PADDING : FOCUS_PADDING);
  const detailWidth = detail ? detail.width / (1 - DETAIL_MARGIN_X * 2) : 0;
  const detailHeight = detail ? (detail.height + target.height * DETAIL_GAP) / (1 - DETAIL_MARGIN_TOP - DETAIL_MARGIN_BOTTOM) : 0;
  const needWidth = withDetail ? Math.max(target.width * DETAIL_WIDTH, detailWidth) : target.width + pad * 2;
  const needHeight = withDetail ? Math.max(target.height * DETAIL_HEIGHT, detailHeight) : target.height + pad * 2;
  const width = Math.max(needWidth, needHeight * aspect, from.width / MAX_ZOOM_PER_MOVE);
  const height = width / aspect;
  const middle = center(target);
  const y = withDetail ? target.y - height * DETAIL_MARGIN_TOP : middle.y - height / 2;
  return { x: middle.x - width / 2, y, width, height };
}

function detailStage(target: Box, window: Camera): Box {
  const top = target.y + target.height * DETAIL_GAP;
  const marginX = window.width * DETAIL_MARGIN_X;
  const bottom = window.y + window.height * (1 - DETAIL_MARGIN_BOTTOM);
  return { x: window.x + marginX, y: top, width: window.width - marginX * 2, height: Math.max(0, bottom - top) };
}

/** Legacy name of `zoomWindow`. */
export const drillWindow = zoomWindow;

/** Other elements inside the zoomed view fade out so the detail has the room. */
function hideNeighbours(draft: StoryDraft, still: Still, keepId: string, window: Camera): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(still.states)) {
    const content = draft.elements.find((item) => item.id === id)?.content;
    const stroke = content ? isStrokeContent(content) : false;
    const overlaps = box.x < window.x + window.width && box.x + box.width > window.x && box.y < window.y + window.height && box.y + box.height > window.y;
    states[id] = id !== keepId && !stroke && overlaps ? { ...box, opacity: 0 } : box;
  }
  return states;
}
