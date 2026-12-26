import type { CSSProperties } from 'react';
import type { Frame } from '@visual-flow/story-core';

/** The shape of a story as CSS variables: `globals.css` sizes the stage and what holds it with them. A story that names none is 16:9 there. */

export const isPortrait = ({ designWidth, designHeight }: Frame): boolean => designHeight > designWidth;

/** 16:9, the shape of every story made before there were others. */
export const isWidescreen = ({ designWidth, designHeight }: Frame): boolean => designWidth * 9 === designHeight * 16;

const greatestCommonDivisor = (a: number, b: number): number => (b === 0 ? a : greatestCommonDivisor(b, a % b));

/** For the stage itself, and for a container that has a size before its stage does. */
export function stageVars({ designWidth, designHeight }: Frame): CSSProperties {
  const divisor = greatestCommonDivisor(designWidth, designHeight);
  const variables: Record<`--stage-${string}`, string> = {
    '--stage-ratio': `${designWidth / divisor} / ${designHeight / divisor}`,
    '--stage-width': `${designWidth}px`,
    '--stage-height': `${designHeight}px`,
  };
  return variables;
}

/**
 * The width a stage's canvas is scaled to. In whole pixels, or, with `isFilled`, to the stage's own width (whatever scales
 * its parents): so a speaker at the right edge ends with the stage. The browser draws a stage whose width has a fraction up
 * to the next whole pixel, so its canvas goes one further; the stage cuts it off.
 */
export function canvasWidth(stage: HTMLElement, isFilled: boolean): number {
  const width = isFilled ? parseFloat(getComputedStyle(stage).width) : NaN;
  if (Number.isNaN(width)) return stage.clientWidth;
  return Number.isInteger(width) ? width : width + 1;
}
