import { getMap, mixColors, splitRegionRef, type ContentOf, type Element, type MapColors, type OutlineDetail } from '@visual-flow/story-core';
import { outlinesOf, sharedBorders } from '@visual-flow/story-maps';
import { borderWidth } from './map-border';
import type { EdgeFades } from './map-view';

/** A mask that fades the sides of the map that lie inside the view. None when no side does. */
function edgeMask({ left, right, top, bottom }: EdgeFades, cut: string | undefined) {
  if (Math.max(left, right, top, bottom) < 0.0001) return cut === undefined ? undefined : { maskImage: cut };
  const percent = (share: number): string => `${Number((share * 100).toFixed(2))}%`;
  const fade = (direction: string, start: number, end: number): string => `linear-gradient(${direction}, transparent, #000 ${percent(start)}, #000 ${percent(1 - end)}, transparent)`;
  return { maskImage: [fade('to right', left, right), fade('to bottom', top, bottom), ...(cut === undefined ? [] : [cut])].join(', '), maskComposite: 'intersect' };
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
  detail,
  dim,
  drawnWidth,
  cameraScale,
  edges,
  cut,
  isLight = false,
}: {
  mapId: string;
  content: ContentOf<'map'>;
  elements: readonly Element[];
  colors: MapColors;
  /** The level of the outlines, the same for the whole story. */
  detail: OutlineDetail;
  dim: number;
  /** Width of the map before the camera. */
  drawnWidth: number;
  cameraScale: number;
  edges: EdgeFades;
  /** The mask of a map in one half of the view, see `halfMask`. */
  cut?: string;
  /**
   * For a story that goes close to the map, where a browser draws all of it anew in every frame:
   * no coastlines, each border once, and a dimmed map in a solid colour mixed with that of the
   * stage. Only for a map that stands on its own, with nothing but the stage behind it.
   */
  isLight?: boolean;
}) {
  const map = getMap(content.map);
  const outlines = outlinesOf(content.map, detail);
  if (!map || !outlines) return null;
  const own = new Set(elements.flatMap(({ parentId, content: each }) => (parentId === mapId && each.kind === 'map-region' ? [splitRegionRef(each.region)?.code] : [])));
  const strokeWidth = borderWidth(map, drawnWidth, cameraScale);
  return (
    <svg viewBox={`0 0 ${map.width} ${map.height}`} role="img" aria-label={map.title} style={{ display: 'block', width: '100%', height: '100%', ...edgeMask(edges, cut) }}>
      <g fill={isLight ? mixColors(colors.border, colors.land, 1 - dim) : colors.land} fillRule="evenodd" {...(isLight ? {} : { stroke: colors.border, strokeWidth, strokeLinejoin: 'round' as const, opacity: 1 - dim })}>
        <path d={outlines.land} />
        {map.regions.map(({ code }) => (own.has(code) ? null : <path key={code} data-region={code} d={outlines.regions[code]} />))}
        {isLight ? <path data-borders="" d={sharedBorders(outlines, new Set([...own].filter((code) => code !== undefined)))} fill="none" stroke={colors.border} strokeWidth={strokeWidth} strokeLinejoin="round" /> : null}
      </g>
    </svg>
  );
}
