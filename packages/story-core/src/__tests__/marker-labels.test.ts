import { describe, expect, it } from 'vitest';
import { MARKER_LABEL, chooseSides, getMap, markerLabelBoxes, projectLonLat, type MarkerLabel } from '../index';
import type { MarkerSide } from '../types';
import { textSize } from '../verbs/children';
import { mapElements, type InlineMapContent, type InlineMapMarker } from '../verbs/map-elements';
import { OFFICES } from './map-helpers';
import { noOverlap } from './place-helpers';

const MAP = { width: 1920, height: 1080 };
const HEIGHT = MARKER_LABEL.nameFont / 0.52;
const at = (x: number, y: number, words = 'City', side?: MarkerSide): MarkerLabel => ({ at: { x, y }, radius: 12.8, name: textSize(words, HEIGHT), ...(side ? { side } : {}) });

/** The sides of the markers of an inline map, in their order. */
const sidesOf = (markers: InlineMapMarker[], rest: Partial<InlineMapContent> = {}) =>
  mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers, ...rest } }).flatMap(({ content }) => (content.kind === 'marker' ? [content.labelAt] : []));

const boxesOf = (markers: readonly MarkerLabel[], sides: readonly MarkerSide[]) =>
  Object.fromEntries(
    markers.flatMap((marker, index) => {
      const { name, figure } = markerLabelBoxes(marker, sides[index]!);
      const { x, y } = marker.at;
      return [[`dot ${index}`, { x: x - 8, y: y - 8, width: 16, height: 16 }], [`name ${index}`, name!], ...(figure ? [[`figure ${index}`, { ...figure, y: figure.y + MARKER_LABEL.overlap, height: figure.height - MARKER_LABEL.overlap }]] : [])];
    }),
  );

describe('the boxes around a marker', () => {
  const label: MarkerLabel = { ...at(500, 300), figure: textSize('180', 54) };

  it('put the name level with the marker and the figure under it, beside the marker', () => {
    const { name, figure } = markerLabelBoxes(label, 'right');
    expect(name!.y + name!.height / 2).toBeCloseTo(300);
    expect([name!.x, figure!.x]).toEqual([500 + 12.8 + 6, 500 + 12.8 + 6]);
    expect(figure!.y).toBeCloseTo(name!.y + name!.height - 6);
    const left = markerLabelBoxes(label, 'left');
    for (const box of [left.name!, left.figure!]) expect(box.x + box.width).toBeCloseTo(500 - 12.8 - 6);
  });

  it('put the name over the figure, also above the marker, both centred', () => {
    for (const side of ['above', 'below'] as const) {
      const { name, figure } = markerLabelBoxes(label, side);
      expect(name!.y).toBeLessThan(figure!.y);
      for (const box of [name!, figure!]) expect(box.x + box.width / 2).toBeCloseTo(500);
      if (side === 'above') expect(figure!.y + figure!.height).toBeCloseTo(300 - 12.8 - 6);
      else expect(name!.y).toBeCloseTo(300 + 12.8 + 6);
    }
  });
});

describe('chooseSides', () => {
  it('keeps the names of the five offices apart: Brussels to the left, the others to the right', () => {
    expect(sidesOf(OFFICES)).toEqual(['right', 'right', 'right', 'left', 'right']);
    const index = getMap('western-europe')!;
    const labels = OFFICES.map(({ name, lon, lat }): MarkerLabel => ({ ...at(0, 0, name), at: projectLonLat(index, lon, lat) }));
    const sides = chooseSides(labels, [], MAP);
    const { 'dot 3': _brussels, 'dot 4': _antwerp, ...others } = boxesOf(labels, sides);
    // The two dots touch; the lint allows that much.
    noOverlap(others);
  });

  it('keeps a side the author sets, and the neighbour makes room', () => {
    const offices = OFFICES.map((office) => (office.name === 'Antwerp' ? { ...office, labelAt: 'left' as const } : office));
    // Below and not on the right, where its name would reach the marker of Frankfurt.
    expect(sidesOf(offices)).toEqual(['right', 'right', 'right', 'below', 'left']);
  });

  it('turns to the left at the right edge of the map', () => {
    expect(chooseSides([at(1880, 500)], [], MAP)).toEqual(['left']);
    expect(chooseSides([at(960, 500)], [], MAP)).toEqual(['right']);
  });

  it('gives three cities within 20 px three different sides', () => {
    const sides = chooseSides([at(960, 500), at(972, 508), at(962, 515)], [], MAP);
    expect(new Set(sides).size).toBe(3);
  });

  it('keeps off the name of a region when another side is free, and prefers it to another marker', () => {
    const region = { x: 985, y: 480, width: 120, height: 40 };
    expect(chooseSides([at(960, 500)], [region], MAP)).toEqual(['left']);
    const crowd = [at(880, 500, 'A', 'right'), at(960, 440, 'Long name', 'below'), at(960, 560, 'Long name', 'above')];
    expect(chooseSides([at(960, 500), ...crowd], [region], MAP)[0]).toBe('right');
    const zurich = OFFICES.slice(0, 1);
    expect(sidesOf(zurich)).toEqual(['right']);
    expect(sidesOf(zurich, { regions: ['CH'] })).not.toEqual(['right']);
  });

  it('answers the same for the same markers', () => {
    const crowd = Array.from({ length: 8 }, (_, index) => at(900 + index * 17, 500 + ((index * 29) % 50)));
    expect(chooseSides(crowd, [], MAP)).toEqual(chooseSides(crowd, [], MAP));
  });

  it('finds a place for ten markers across the map', () => {
    const cities: Array<[string, number, number]> = [['Lisbon', -9.14, 38.72], ['Madrid', -3.7, 40.42], ['Barcelona', 2.17, 41.39], ['Paris', 2.35, 48.86], ['London', -0.13, 51.51], ['Dublin', -6.26, 53.35], ['Amsterdam', 4.9, 52.37], ['Brussels', 4.35, 50.85], ['Milan', 9.19, 45.46], ['Copenhagen', 12.57, 55.68]];
    const index = getMap('western-europe')!;
    const labels = cities.map(([name, lon, lat]): MarkerLabel => ({ ...at(0, 0, name), at: projectLonLat(index, lon, lat) }));
    noOverlap(boxesOf(labels, chooseSides(labels, [], MAP)));
  });
});
