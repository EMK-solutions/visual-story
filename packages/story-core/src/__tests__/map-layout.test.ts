import { describe, expect, it } from 'vitest';
import { getMap, getRegion, resolveWorldStates } from '../index';
import type { Element } from '../types';
import type { Box } from '../verbs/arrange';
import { naturalSize, withChildren } from '../verbs/children';
import { mapElements, type InlineMapRegion } from '../verbs/map-elements';
import { mapBoxIn, mapLayout, regionLayout } from '../verbs/map-layout';

const EUROPE = getMap('western-europe')!;
const europe = (regions: Array<string | InlineMapRegion>): Element[] => mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions } });
const byId = (elements: readonly Element[], id: string): Element => elements.find((element) => element.id === id)!;
const middle = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

function worldOf(elements: readonly Element[], box: Box) {
  return resolveWorldStates(elements, withChildren(elements, { europe: { ...box, opacity: 1 } }));
}

function expectBox(actual: Box | undefined, expected: Box): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) expect(actual?.[key], key).toBeCloseTo(expected[key], 6);
}

describe('regions on a map', () => {
  const all = europe(EUROPE.regions.map(({ code }) => code));

  it('have the boxes of the index on a map of its own size', () => {
    const world = worldOf(all, { x: 0, y: 0, width: 1920, height: 1080 });
    for (const { code, box } of EUROPE.regions) expectBox(world[`europe-${code.toLowerCase()}`], box);
    expect(mapLayout(byId(all, 'europe'), all).size).toEqual({ width: 1920, height: 1080 });
  });

  it('scale and move with the map', () => {
    const world = worldOf(all, { x: 100, y: 50, width: 960, height: 540 });
    for (const { code, box } of EUROPE.regions) {
      expectBox(world[`europe-${code.toLowerCase()}`], { x: 100 + box.x / 2, y: 50 + box.y / 2, width: box.width / 2, height: box.height / 2 });
    }
  });

  it('have the natural size of their box, with and without labels', () => {
    const { width, height } = getRegion('western-europe/CH')!.box;
    const plain: Element = { id: 'a', content: { kind: 'map-region', region: 'western-europe/CH' } };
    const elements = europe(['CH']);
    expect(naturalSize(plain, [plain])).toEqual({ width, height });
    expect(naturalSize(byId(elements, 'europe-ch'), elements)).toEqual({ width, height });
  });

  it('say which region or map is unknown', () => {
    const lost: Element = { id: 'a', content: { kind: 'map-region', region: 'western-europe/XX' } };
    expect(() => naturalSize(lost, [lost])).toThrow('Unknown region "western-europe/XX"');
    const map: Element = { id: 'a', content: { kind: 'map', map: 'atlantis' } };
    expect(() => naturalSize(map, [map])).toThrow('Unknown map "atlantis"');
  });
});

describe('labels of a region', () => {
  const FRANCE = getRegion('western-europe/FR')!;
  const anchor = { x: FRANCE.anchor.x - FRANCE.box.x, y: FRANCE.anchor.y - FRANCE.box.y };
  const boxesOf = (region: string | InlineMapRegion): Record<string, Box> => {
    const elements = europe([region]);
    return regionLayout(elements[1]!, elements).boxes;
  };

  it('centre a name that stands alone on the anchor', () => {
    const name = boxesOf('FR')['europe-fr-name']!;
    expect(name.height).toBe(54);
    expect(middle(name).x).toBeCloseTo(anchor.x, 6);
    expect(middle(name).y).toBeCloseTo(anchor.y, 6);
  });

  it('centre the name above the figure, with a small overlap', () => {
    const { 'europe-fr-name': name, 'europe-fr-figure': figure } = boxesOf({ code: 'FR', figure: '368' });
    expect(figure!.height).toBe(70);
    expect(name!.y + name!.height - figure!.y).toBeCloseTo(8, 6);
    expect((name!.y + figure!.y + figure!.height) / 2).toBeCloseTo(anchor.y, 6);
    expect(middle(figure!).x).toBeCloseTo(anchor.x, 6);
  });

  it('keep the name in place whether the figure shows or not', () => {
    const elements = europe([{ code: 'FR', figure: '368' }]);
    const still = (held: string[]) => withChildren(elements, { europe: { x: 0, y: 0, width: 1920, height: 1080, opacity: 1 } }, new Set(held));
    const hidden = still(['europe-fr-figure']);
    expect(hidden['europe-fr-figure']?.opacity).toBe(0);
    expect(hidden['europe-fr-name']).toEqual(still([])['europe-fr-name']);
  });

  it('may be larger than a small region', () => {
    const name = europe(['LU']);
    const box = regionLayout(name[1]!, name).boxes['europe-lu-name']!;
    expect(box.width).toBeGreaterThan(getRegion('western-europe/LU')!.box.width);
    expect(box.x).toBeLessThan(0);
  });
});

describe('mapBoxIn', () => {
  it('is the largest 16:9 box, in the middle', () => {
    expect(mapBoxIn({ x: 0, y: 0, width: 1920, height: 1080 })).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(mapBoxIn({ x: 10, y: 0, width: 1600, height: 1600 })).toEqual({ x: 10, y: 350, width: 1600, height: 900 });
    expect(mapBoxIn({ x: 0, y: 0, width: 2000, height: 900 })).toEqual({ x: 200, y: 0, width: 1600, height: 900 });
  });
});
