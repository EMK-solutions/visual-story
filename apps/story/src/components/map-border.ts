import type { MapIndex } from '@visual-flow/story-core';

/** Thickness of a border on the frame, in design pixels, at every size of the map and every zoom. */
export const BORDER_PIXELS = 1.5;

/** The stroke of a map's borders in map units. `drawnWidth`: width of the whole map before the camera. */
export function borderWidth(map: Pick<MapIndex, 'width'>, drawnWidth: number, cameraScale: number): number {
  const pixelsPerUnit = (drawnWidth * cameraScale) / map.width;
  return pixelsPerUnit > 0 ? BORDER_PIXELS / pixelsPerUnit : 0;
}
