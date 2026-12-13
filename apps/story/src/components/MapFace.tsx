import { getMap, splitRegionRef, type ContentOf, type Element, type MapColors } from '@visual-flow/story-core';
import { outlinesOf } from '@visual-flow/story-maps';
import { borderWidth } from './map-border';

/** The outer part of a map that fades when the map does not fill the frame. */
const EDGE_SHARE = 0.06;
/** A map this much narrower than the frame has the whole fade; between that and the full width it grows, so it does not jump while a map shrinks. */
const FULL_EDGE_AT = 0.1;

/** A mask that fades the map's edges, which are cut off inside the frame. None for a map as wide as the frame. */
function edgeMask(shareOfFrame: number) {
  const edge = EDGE_SHARE * Math.min(1, (1 - shareOfFrame) / FULL_EDGE_AT);
  if (edge < 0.0001) return undefined;
  const percent = (share: number): string => `${Number((share * 100).toFixed(2))}%`;
  const fade = (direction: string): string => `linear-gradient(${direction}, transparent, #000 ${percent(edge)}, #000 ${percent(1 - edge)}, transparent)`;
  return { maskImage: `${fade('to right')}, ${fade('to bottom')}`, maskComposite: 'intersect' };
}

/**
 * The backdrop of a map: plain land and the regions the story does not act on. A region
 * with an element of its own is left out, or the land would show through it.
 */
export function MapFace({
  mapId,
  content,
  elements,
  colors,
  dim,
  drawnWidth,
  cameraScale,
  frameWidth,
}: {
  mapId: string;
  content: ContentOf<'map'>;
  elements: readonly Element[];
  colors: MapColors;
  dim: number;
  /** Width of the map before the camera. */
  drawnWidth: number;
  cameraScale: number;
  frameWidth: number;
}) {
  const map = getMap(content.map);
  const outlines = outlinesOf(content.map);
  if (!map || !outlines) return null;
  const own = new Set(elements.flatMap(({ parentId, content: each }) => (parentId === mapId && each.kind === 'region' ? [splitRegionRef(each.region)?.code] : [])));
  return (
    <svg viewBox={`0 0 ${map.width} ${map.height}`} role="img" aria-label={map.title} style={{ display: 'block', width: '100%', height: '100%', ...edgeMask((drawnWidth * cameraScale) / frameWidth) }}>
      <g fill={colors.land} fillRule="evenodd" stroke={colors.border} strokeWidth={borderWidth(map, drawnWidth, cameraScale)} strokeLinejoin="round" opacity={1 - dim}>
        <path d={outlines.land} />
        {map.regions.map(({ code }) => (own.has(code) ? null : <path key={code} data-region={code} d={outlines.regions[code]} />))}
      </g>
    </svg>
  );
}
