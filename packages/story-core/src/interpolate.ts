import type { ElementState, RestingTransform, TimingWindow, TransitionEase, TransitionPath } from './types';

/** Scale starts this far behind position on settle and arrive, then catches up. */
const SCALE_LAG = 0.15;

export interface MotionSample {
  ease?: TransitionEase;
  path?: TransitionPath;
  /** Size and place on one curve for every ease: a box then keeps to the edge of a viewport that changes its size. */
  isInStep?: boolean;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/**
 * Progress of one element inside a move that has reached `t`. With a window,
 * the element waits before `start` and is done after `end`.
 */
export function windowProgress(t: number, window?: TimingWindow): number {
  const clock = clampUnit(t);
  if (!window) return clock;
  const span = window.end - window.start;
  if (span <= 0) return clock >= window.end ? 1 : 0;
  return clampUnit((clock - window.start) / span);
}

/** The progress of everything that a window is for, and of the opacity when the window is for that alone. */
export function windowed(t: number, window: TimingWindow | undefined): { progress: number; opacity?: number } {
  return window?.only === 'opacity' ? { progress: clampUnit(t), opacity: windowProgress(t, window) } : { progress: windowProgress(t, window) };
}

/** Progress 0..1 for a transition curve. `t` outside 0..1 is clamped. */
export function easeProgress(ease: TransitionEase, t: number): number {
  const progress = clampUnit(t);
  switch (ease) {
    case 'linear':
      return progress;
    case 'arrive':
      return 1 - (1 - progress) ** 3;
    case 'depart':
      return progress ** 3;
    case 'settle':
    case 'glide':
      return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  }
}

/**
 * Box at progress `t` from 0 to 1.
 * Settle and arrive ease size later than position when the box actually resizes, unless the move is in step.
 * An arc bends a long travel off the straight line and is zero at both ends.
 */
export function interpolateElementState(
  from: ElementState,
  to: ElementState,
  t: number,
  motion: MotionSample = {},
): ElementState {
  const ease = motion.ease ?? 'settle';
  const clock = clampUnit(t);
  const travel = easeProgress(ease, clock);
  const resize =
    ease === 'settle' || ease === 'arrive'
      ? easeProgress(ease, lagClock(clock))
      : travel;
  const sizeChanges = from.width !== to.width || from.height !== to.height;
  const scale = sizeChanges && motion.isInStep !== true ? resize : travel;
  const place = placeOnPath(from, to, travel, motion.path ?? 'straight');
  const selection = from.selection == null && to.selection == null ? undefined : lerp(from.selection ?? 0, to.selection ?? 0, travel);
  const draw = from.draw == null && to.draw == null ? undefined : lerp(from.draw ?? 1, to.draw ?? 1, travel);
  const value = from.value == null && to.value == null ? undefined : lerp(from.value ?? to.value ?? 0, to.value ?? from.value ?? 0, travel);
  const highlight = blendLook(from.highlight, to.highlight, travel);
  const dim = blendLook(from.dim, to.dim, travel);
  const half = blendLook(from.half, to.half, travel);
  const raise = blendLook(from.raise, to.raise, travel);
  return {
    x: place.x,
    y: place.y,
    width: lerp(from.width, to.width, scale),
    height: lerp(from.height, to.height, scale),
    opacity: lerp(from.opacity, to.opacity, travel),
    ...(selection != null && selection > 0.001 ? { selection } : {}),
    ...(draw != null ? { draw } : {}),
    ...(value != null ? { value } : {}),
    ...(highlight != null ? { highlight } : {}),
    ...(dim != null ? { dim } : {}),
    ...(half != null ? { half } : {}),
    ...(raise != null ? { raise } : {}),
  };
}

/** A value of a map or a region: missing at one end means 0, and 0 is kept. */
function blendLook(from: number | undefined, to: number | undefined, t: number): number | undefined {
  return from == null && to == null ? undefined : lerp(from ?? 0, to ?? 0, t);
}

/**
 * Delta from a resting box. The renderer applies this as CSS translate and
 * scale (transform-origin: center) and does not tween left, top, width, or height.
 */
export function transformFromRestingBox(
  current: ElementState,
  resting: ElementState,
): RestingTransform {
  const scaleX = resting.width === 0 ? 1 : current.width / resting.width;
  const scaleY = resting.height === 0 ? 1 : current.height / resting.height;
  const restCenterX = resting.x + resting.width / 2;
  const restCenterY = resting.y + resting.height / 2;
  const currentCenterX = current.x + current.width / 2;
  const currentCenterY = current.y + current.height / 2;
  return {
    translateX: currentCenterX - restCenterX,
    translateY: currentCenterY - restCenterY,
    scaleX,
    scaleY,
    opacity: current.opacity,
  };
}

export function cssTransform(delta: RestingTransform): string {
  return `translate(${delta.translateX}px, ${delta.translateY}px) scale(${delta.scaleX}, ${delta.scaleY})`;
}

/** CSS box for one element at the current sample. `reflow` is live HTML; `scale` is the resting picture. */
export interface PlacedBox {
  left: number;
  top: number;
  width: number;
  height: number;
  transform: string;
  opacity: number;
}

/**
 * The resting box in the shape of the current one: as high as it was and as wide as
 * the current box is for that height, around the same middle. Placed from it, an
 * element whose box got wider or narrower is scaled evenly, so its letters and
 * corners are not stretched.
 */
export function restInShapeOf(current: ElementState, resting: ElementState): ElementState {
  if (current.height <= 0 || resting.height <= 0) return resting;
  const width = (current.width * resting.height) / current.height;
  return { ...resting, x: resting.x + (resting.width - width) / 2, width };
}

export function placeElement(
  current: ElementState,
  resting: ElementState,
  fit: 'scale' | 'reflow' = 'scale',
): PlacedBox {
  if (fit === 'reflow') {
    return {
      left: current.x,
      top: current.y,
      width: current.width,
      height: current.height,
      transform: 'none',
      opacity: current.opacity,
    };
  }
  const delta = transformFromRestingBox(current, resting);
  return {
    left: resting.x,
    top: resting.y,
    width: resting.width,
    height: resting.height,
    transform: cssTransform(delta),
    opacity: current.opacity,
  };
}

function placeOnPath(
  from: ElementState,
  to: ElementState,
  travel: number,
  path: TransitionPath,
): { x: number; y: number } {
  const x = lerp(from.x, to.x, travel);
  const y = lerp(from.y, to.y, travel);
  if (path !== 'arc') return { x, y };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x, y };
  const bulge = Math.sin(Math.PI * travel) * distance * 0.08;
  return {
    x: x + (-dy / distance) * bulge,
    y: y + (dx / distance) * bulge,
  };
}

function lagClock(t: number): number {
  if (t <= SCALE_LAG) return 0;
  return (t - SCALE_LAG) / (1 - SCALE_LAG);
}

function clampUnit(t: number): number {
  if (!Number.isFinite(t) || t < 0) return 0;
  if (t > 1) return 1;
  return t;
}
