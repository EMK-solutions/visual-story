import { useId } from 'react';
import type { Flag } from '@visual-flow/story-core';
import type { PhotoPlace } from './PhotoFill';

/** How much black lies over a flag on the sides of a raised country. */
const SIDE_VEIL = 0.45;

/**
 * A flag inside an outline, over the country's colour. Bands are stretched to the box, so each
 * keeps its share of the country; a figure in the middle keeps its shape on the flag's ground.
 */
export function FlagFill({ path, box, flag, opacity, isSide = false }: {
  path: string;
  box: PhotoPlace;
  flag: Flag;
  opacity: number;
  /** For the sides of a raised country: darker, and the outline is made of stripes that may lie over each other. */
  isSide?: boolean;
}) {
  const clipId = useId();
  const { x, y, width, height } = box;
  return (
    <g data-flag="" opacity={opacity}>
      <clipPath id={clipId}>
        <path d={path} clipRule={isSide ? 'nonzero' : 'evenodd'} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <path d={path} fill={flag.ground} fillRule={isSide ? 'nonzero' : 'evenodd'} />
        <svg x={x} y={y} width={width} height={height} viewBox={`0 0 ${flag.width} ${flag.height}`} preserveAspectRatio={flag.fit === 'stretch' ? 'none' : 'xMidYMid meet'}>
          {flag.shapes.map(({ path: shape, color }, index) => (
            <path key={index} d={shape} fill={color} />
          ))}
        </svg>
        {isSide ? <path d={path} opacity={SIDE_VEIL} /> : null}
      </g>
    </g>
  );
}
