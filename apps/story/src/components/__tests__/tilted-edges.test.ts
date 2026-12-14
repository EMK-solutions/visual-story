import { DEMO_FRAME, tiltPlane, type Camera } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { edgeFades } from '../map-view';
import { tiltedEdgeMask } from '../tilt/tilted-edges';

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
const mask = (tilt: number, map = FRAME, camera: Camera = FRAME, isOpening = false) => tiltedEdgeMask(map, tiltPlane(camera, DEMO_FRAME, tilt), camera, DEMO_FRAME, isOpening);
/** Angle, and where each gradient starts and ends, in pixels. */
const gradientsOf = (value: ReturnType<typeof mask>) => [...(value?.maskImage ?? '').matchAll(/linear-gradient\((-?[\d.]+)deg, transparent (-?[\d.]+)px, #000 (-?[\d.]+)px\)/g)].map((found) => found.slice(1).map(Number) as [number, number, number]);

describe('tiltedEdgeMask', () => {
  it('has the fades of the flat map when nothing is tilted', () => {
    const map = { x: 60, y: 20, width: 1700, height: 956.25 };
    for (const isOpening of [false, true]) {
      const { left, right, top, bottom } = edgeFades(map, FRAME, isOpening);
      const [toRight, toLeft, toBottom, toTop] = gradientsOf(mask(0, map, FRAME, isOpening));
      const expected = [[90, 60, 60 + left * 1700], [-90, 160, 160 + right * 1700], [180, 20, 20 + top * 956.25], [0, 103.75, 103.75 + bottom * 956.25]];
      [toRight, toLeft, toBottom, toTop].forEach((gradient, index) => gradient!.forEach((value, part) => expect(value).toBeCloseTo(expected[index]![part]!, 1)));
    }
  });

  it('fades every side of a map that fills the flat view, the slanted ones square to how they are seen', () => {
    const gradients = gradientsOf(mask(45));
    expect(gradients.map(([angle]) => Math.round(angle))).toEqual([114, -114, 180, 0]);
    const [, start, end] = gradients[2]!;
    expect(start).toBeCloseTo(tiltPlane(FRAME, DEMO_FRAME, 45).toFrame({ x: 0, y: 0 }).y, 1);
    expect(end - start).toBeGreaterThan(130);
  });

  it('grows without a jump while the map tips', () => {
    const widths = Array.from({ length: 91 }, (_, step) => gradientsOf(mask(step / 2)).find(([angle]) => angle === 180)).map((far) => (far ? far[2] - far[1] : 0));
    expect(widths[0]).toBe(0);
    widths.slice(1).forEach((width, index) => expect(Math.abs(width - widths[index]!)).toBeLessThan(7));
  });

  it('does not fade the near side of a map that reaches below the frame', () => {
    expect(gradientsOf(mask(45, { x: 0, y: 0, width: 1920, height: 1300 })).map(([angle]) => Math.round(angle))).toEqual([114, -114, 180]);
  });

  it('is none for a map much larger than the view', () => {
    expect(mask(50, FRAME, { x: 900, y: 500, width: 240, height: 135 })).toBeUndefined();
  });
});
