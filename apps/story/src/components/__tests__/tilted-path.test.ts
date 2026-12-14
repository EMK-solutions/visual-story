import { DEMO_FRAME, TILT, getMap, tiltPlane, type Camera } from '@visual-flow/story-core';
import { loadOutlines, ringsOf, type MapOutlines } from '@visual-flow/story-maps';
import { beforeAll, describe, expect, it } from 'vitest';
import { boxOnFrame, tiltedPath, type DrawnMap } from '../tilt/tilted-path';

const WHOLE = { x: 0, y: 0, width: 1920, height: 1080 };
const PLACE: DrawnMap = { units: WHOLE, world: WHOLE };
const plane = (tilt: number, camera: Camera = WHOLE) => tiltPlane(camera, DEMO_FRAME, tilt);
const closed = (path: string, tilt: number, camera?: Camera, least?: number) => tiltedPath(ringsOf(path), PLACE, plane(tilt, camera), DEMO_FRAME, { isClosed: true, ...(least === undefined ? {} : { least }) });
const open = (path: string, tilt: number, camera?: Camera) => tiltedPath(ringsOf(path), PLACE, plane(tilt, camera), DEMO_FRAME, { isClosed: false });
/** The corners in pixels, per ring. */
const cornersOf = (path: string): number[][][] => path.split('M').slice(1).map((ring) => ring.replace('Z', '').split('L').map((pair) => pair.split(' ').map((value) => Number(value) / 10)));

describe('tiltedPath', () => {
  let outlines: MapOutlines;
  beforeAll(async () => {
    outlines = await loadOutlines('western-europe');
  });

  it('is the flat outline when nothing is tilted', () => {
    const flat = ringsOf(outlines.regions.CH!).flatMap(({ points }) => [...points]);
    const seen = cornersOf(closed(outlines.regions.CH!, 0, WHOLE, 0)).flat(2);
    expect(seen).toHaveLength(flat.length);
    seen.forEach((value, index) => expect(Math.abs(value - flat[index]!)).toBeLessThanOrEqual(0.0501));
  });

  it('puts every corner at its place on the plane, also of a region in a box of its own', () => {
    const { box } = getMap('western-europe')!.regions.find(({ code }) => code === 'CH')!;
    const world = { x: 400, y: 200, width: box.width * 2, height: box.height * 2 };
    const seen = cornersOf(tiltedPath(ringsOf(outlines.regions.CH!), { units: box, world }, plane(45), DEMO_FRAME, { isClosed: true, least: 0 }))[0]!;
    const { points } = ringsOf(outlines.regions.CH!)[0]!;
    seen.forEach(([x, y], index) => {
      const at = plane(45).toFrame({ x: 400 + (points[index * 2]! - box.x) * 2, y: 200 + (points[index * 2 + 1]! - box.y) * 2 });
      expect(Math.hypot(x! - at.x, y! - at.y)).toBeLessThan(0.08);
    });
  });

  it('leaves out corners that nobody could tell from the last one, but not the first one nor a small ring', async () => {
    const { GB } = (await loadOutlines('western-europe', 'fine')).regions;
    const [whole, short] = [closed(GB!, 45, WHOLE, 0), closed(GB!, 45)].map(cornersOf);
    expect(short!.flat().length).toBeLessThan(whole!.flat().length * 0.9);
    short!.forEach((ring, index) => expect(ring[0]).toEqual(whole![index]![0]));
    expect(cornersOf(closed('M900 500L900.2 500L900 500.2Z', 45))[0]).toHaveLength(3);
    expect(cornersOf(open('M900 500L900.2 500L900.3 500', 45))[0]).toHaveLength(2);
  });

  it('cuts a ring at the near edge and keeps it closed', () => {
    const near = { x: 900, y: 500, width: 240, height: 135 };
    const { nearEdge, toFrame } = plane(TILT.most, near);
    const path = closed('M950 550L1050 550L1050 1080L950 1080Z', TILT.most, near);
    expect(path.endsWith('Z')).toBe(true);
    const lowest = toFrame({ x: 950, y: nearEdge }).y;
    expect(lowest).toBeGreaterThan(1080);
    for (const [, y] of cornersOf(path)[0]!) expect(y).toBeLessThanOrEqual(lowest + 0.1);
  });

  it('cuts an open line into pieces there, and keeps it open', () => {
    const near = { x: 900, y: 500, width: 240, height: 135 };
    const path = open('M950 550L960 1000L980 1000L990 550L1000 560', 45, near);
    expect(path).not.toContain('Z');
    expect(cornersOf(path).map((piece) => piece.length)).toEqual([2, 3]);
  });

  it('leaves out a ring outside the view', () => {
    const near = { x: 900, y: 500, width: 240, height: 135 };
    expect(closed('M0 0L50 0L50 50Z', 45, near)).toBe('');
    expect(closed('M900 1000L950 1000L950 1050Z', 45, near)).toBe('');
    expect(closed('M0 550L1800 550L900 560Z', 45, near)).not.toBe('');
  });

  it('draws at a height above the map', () => {
    const at = tiltedPath(ringsOf('M960 540L1000 540L1000 560Z'), PLACE, plane(45), DEMO_FRAME, { isClosed: true, height: 36 });
    expect(cornersOf(at)[0]![0]![1]).toBeLessThan(540 - 24);
  });
});

describe('boxOnFrame', () => {
  const { box } = getMap('western-europe')!.regions.find(({ code }) => code === 'CH')!;

  it('is the flat box when nothing is tilted, seen through the camera', () => {
    const at = boxOnFrame(box, PLACE, plane(0))!;
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(at[side]).toBeCloseTo(box[side], 6);
    const close = boxOnFrame(box, PLACE, plane(0, { x: 900, y: 500, width: 240, height: 135 }))!;
    expect([close.x, close.y, close.width]).toEqual([expect.closeTo((box.x - 900) * 8), expect.closeTo((box.y - 500) * 8), expect.closeTo(box.width * 8)]);
  });

  it.each([0, 36])('holds the whole outline on a tilted map, %i px above it', async (height) => {
    const outlines = await loadOutlines('western-europe');
    const seen = boxOnFrame(box, PLACE, plane(45), height)!;
    for (const [x, y] of cornersOf(tiltedPath(ringsOf(outlines.regions.CH!), PLACE, plane(45), DEMO_FRAME, { isClosed: true, height })).flat()) {
      expect(x).toBeGreaterThanOrEqual(seen.x - 0.1);
      expect(x).toBeLessThanOrEqual(seen.x + seen.width + 0.1);
      expect(y).toBeGreaterThanOrEqual(seen.y - 0.1);
      expect(y).toBeLessThanOrEqual(seen.y + seen.height + 0.1);
    }
    expect(seen.height).toBeLessThan(box.height);
  });

  it('is cut at the near edge, and is nothing below it', () => {
    const near = { x: 900, y: 500, width: 240, height: 135 };
    const { nearEdge, toFrame } = plane(TILT.most, near);
    const cut = boxOnFrame({ x: 900, y: 550, width: 100, height: 5000 }, PLACE, plane(TILT.most, near))!;
    expect(Object.values(cut).every(Number.isFinite)).toBe(true);
    expect(cut.y + cut.height).toBeCloseTo(toFrame({ x: 900, y: nearEdge }).y, 6);
    expect(boxOnFrame({ x: 900, y: nearEdge + 1, width: 100, height: 50 }, PLACE, plane(TILT.most, near))).toBeUndefined();
  });
});
