import type { ElementState, RestingTransform } from './types';

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** Box at progress `t` from 0 to 1. Values outside that range are clamped. */
export function interpolateElementState(
  from: ElementState,
  to: ElementState,
  t: number,
): ElementState {
  const progress = clampUnit(t);
  return {
    x: lerp(from.x, to.x, progress),
    y: lerp(from.y, to.y, progress),
    width: lerp(from.width, to.width, progress),
    height: lerp(from.height, to.height, progress),
    opacity: lerp(from.opacity, to.opacity, progress),
  };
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

function clampUnit(t: number): number {
  if (!Number.isFinite(t) || t < 0) return 0;
  if (t > 1) return 1;
  return t;
}
