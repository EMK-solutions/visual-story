import type { CSSProperties } from 'react';
import type { Frame } from '@visual-flow/story-core';

/** The shape of a story as CSS variables: `globals.css` sizes the stage and what holds it with them. A story that names none is 16:9 there. */

export const isPortrait = ({ designWidth, designHeight }: Frame): boolean => designHeight > designWidth;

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
