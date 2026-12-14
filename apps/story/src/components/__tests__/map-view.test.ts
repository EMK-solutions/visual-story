import { compileScript, type Element, type ElementState } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import mapZoom from '../../../scripts/map-zoom.script.json';
import offices from '../../../scripts/uc-map-012.script.json';
import worldDemo from '../../../scripts/uc-map-006.script.json';
import cantonsDemo from '../../../scripts/uc-map-007.script.json';
import { edgeFades, exactlyPlaced, frameRest, goesClose, moveShare, opensAlone, viewShare } from '../map-view';

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
const NONE = { left: 0, right: 0, top: 0, bottom: 0 };

describe('edgeFades', () => {
  it('is none for a map as large as the view, and for a close view', () => {
    expect(edgeFades(FRAME, FRAME)).toEqual(NONE);
    expect(edgeFades(FRAME, { x: 900, y: 500, width: 240, height: 135 })).toEqual(NONE);
    expect(edgeFades(FRAME, { x: 0, y: 945, width: 240, height: 135 })).toEqual(NONE);
  });

  it('is the same on every side of a map in the middle, whole from 5% inside the view on', () => {
    for (const share of [0.9, 0.5]) {
      const map = { x: (1920 * (1 - share)) / 2, y: (1080 * (1 - share)) / 2, width: 1920 * share, height: 1080 * share };
      for (const fade of Object.values(edgeFades(map, FRAME))) expect(fade).toBeCloseTo(0.06);
    }
    const nearly = edgeFades({ x: 48, y: 27, width: 1824, height: 1026 }, FRAME);
    for (const fade of Object.values(nearly)) expect(fade).toBeCloseTo(0.03);
  });

  it('is only on the sides inside the view when the camera goes past the map', () => {
    const { left, right, top, bottom } = edgeFades(FRAME, { x: 480, y: 0, width: 1920, height: 1080 });
    expect([left, top, bottom]).toEqual([0, 0, 0]);
    expect(right).toBeCloseTo(0.06);
  });

  it('grows without a jump while the map shrinks', () => {
    const widths = Array.from({ length: 61 }, (_, step) => 1920 - step * 8).map((width) => edgeFades({ x: (1920 - width) / 2, y: 0, width, height: 1080 }, FRAME).left);
    widths.slice(1).forEach((width, index) => expect(width - widths[index]!).toBeLessThan(0.003));
  });
});

describe('a map that opens out of another one', () => {
  it('stands alone on its way only when the two have different projections and are both in the story', () => {
    const [world, cantons] = [worldDemo, cantonsDemo].map((script) => compileScript(script).story.elements);
    expect([opensAlone(world!, 'western-europe'), opensAlone(world!, 'world')]).toEqual([true, false]);
    expect([opensAlone(cantons!, 'ch/cantons'), opensAlone(cantons!, 'western-europe')]).toEqual([false, false]);
  });

  it('then has a wider fade, which is gone without a jump when the map fills the view', () => {
    expect(edgeFades({ x: 480, y: 270, width: 960, height: 540 }, FRAME, true).right).toBeCloseTo(0.16);
    expect(edgeFades(FRAME, FRAME, true)).toEqual(NONE);
    const widths = Array.from({ length: 61 }, (_, step) => 1920 - step * 8).map((width) => edgeFades({ x: (1920 - width) / 2, y: 0, width, height: 1080 }, FRAME, true).left);
    widths.slice(1).forEach((width, index) => expect(width - widths[index]!).toBeLessThan(0.003));
  });
});

describe('moveShare', () => {
  it('is 1 between two equal cameras', () => {
    expect(moveShare(1, 1, 1)).toBe(1);
    expect(moveShare(6.5, 6.5, 6.5)).toBe(1);
  });

  it('goes from 0 to 1 with the width of the view, both ways', () => {
    for (const [from, to] of [[1, 8], [8, 1]] as const) {
      expect([moveShare(from, to, from), moveShare(from, to, to)]).toEqual([0, 1]);
      expect(moveShare(from, to, 1 / ((1 / from + 1 / to) / 2))).toBeCloseTo(0.5);
    }
  });
});

describe('viewShare', () => {
  it('goes with the tilt when the camera stands still, and with the camera in any other move', () => {
    const [flat, tipped, close] = [{ zoom: 1, tilt: 0 }, { zoom: 1, tilt: 45 }, { zoom: 4, tilt: 45 }];
    expect([0, 9, 45].map((tilt) => viewShare(flat, tipped, { zoom: 1, tilt }))).toEqual([0, 0.2, 1]);
    expect(viewShare(tipped, flat, { zoom: 1, tilt: 9 })).toBeCloseTo(0.8);
    expect(viewShare(flat, close, { zoom: 2, tilt: 30 })).toBe(moveShare(1, 4, 2));
    expect(viewShare(tipped, tipped, tipped)).toBe(1);
  });
});

describe('frameRest', () => {
  const FRAME_SIZE = { designWidth: 1920, designHeight: 1080, aspectRatio: '16:9' } as const;
  const CLOSE = { x: 800, y: 400, width: 240, height: 135 };
  const rest: ElementState = { x: 820, y: 420, width: 50, height: 10, opacity: 1 };
  const element = (kind: 'stat' | 'map'): Element => ({ id: 'it', content: kind === 'map' ? { kind, map: 'western-europe' } : { kind, value: 41, label: 'Revenue' } });

  it('is as large as in a view of the whole frame for an element that first shows close, around the same middle', () => {
    expect(frameRest(element('stat'), rest, CLOSE, FRAME_SIZE)).toEqual({ ...rest, x: 645, y: 385, width: 400, height: 80 });
  });

  it('is as it was in a view of the frame, and for a map', () => {
    expect(frameRest(element('stat'), rest, FRAME, FRAME_SIZE)).toBe(rest);
    expect(frameRest(element('map'), rest, CLOSE, FRAME_SIZE)).toBe(rest);
  });
});

describe('a story that goes close', () => {
  const isClose = (script: unknown): boolean => {
    const project = compileScript(script);
    return goesClose(project, project.story.snapshots.map((snapshot) => ({ snapshot, world: snapshot.states })));
  };

  it('has a still with the map wider than the frame', () => {
    expect([isClose(mapZoom), isClose(offices)]).toEqual([true, false]);
  });

  it('or one with the map tipped back', () => {
    const tipped = { ...offices, scenes: [...offices.scenes, { title: 'Closer', steps: [{ verb: 'tilt', map: 'europe', line: 'Closer.' }] }] };
    expect(isClose(tipped)).toBe(true);
  });

  it('places its elements by the transform alone, at the same place', () => {
    expect(exactlyPlaced({ left: 10.4, top: 3.2, width: 5, height: 6, opacity: 1, transform: 'scale(2)' })).toEqual({ left: 0, top: 0, width: 5, height: 6, opacity: 1, transform: 'translate(10.4px, 3.2px) scale(2)' });
  });

  it('leaves out `none`, which is not allowed in a list of transforms', () => {
    expect(exactlyPlaced({ left: 10.4, top: 3.2, width: 5, height: 6, opacity: 1, transform: 'none' }).transform).toBe('translate(10.4px, 3.2px)');
  });
});
