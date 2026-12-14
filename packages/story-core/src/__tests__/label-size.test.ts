import { describe, expect, it } from 'vitest';
import { getMap, getRegion, isLabelBelow, labelsFitLand, nameFit, nameFont, regionNameFit, regionNameFont, resolveWorldStates, textFont } from '../index';
import { labelHeight } from '../maps/label-size';
import { splitLines, splitName } from '../verbs/letters';
import { mapElements, type InlineMapRegion } from '../verbs/map-elements';
import { withChildren } from '../verbs/children';
import { regionLayout } from '../verbs/map-layout';

const fits = (): Record<string, [number, number]> =>
  Object.fromEntries(getMap('western-europe')!.regions.map((region) => {
    const { font, lines } = regionNameFit(region.name, region);
    return [region.code, [font, lines ?? 1]];
  }));

describe('the size of a name', () => {
  it('follows the land, in three steps', () => {
    expect([300, 125, 90, 70, 10].map((room) => nameFont('Switzerland', room))).toEqual([28, 28, 18, 18, 18]);
    expect(nameFont('Switzerland', 100)).toBe(22);
  });

  it('takes two lines only when the name gets larger or fits better by it', () => {
    expect(nameFit('United Kingdom', 400)).toEqual({ font: 28 });
    expect(nameFit('United Kingdom', 130)).toEqual({ font: 28, lines: 2 });
    expect(nameFit('United Kingdom', 10)).toEqual({ font: 18, lines: 2 });
    expect(nameFit('Luxembourg', 10)).toEqual({ font: 18 });
  });

  it('may break a name after a hyphen, as a browser does, but one word only to make it larger', () => {
    expect(splitName('North Rhine-Westphalia')).toEqual(['North Rhine-', 'Westphalia']);
    expect(splitName('Schleswig-Holstein')).toEqual(['Schleswig-', 'Holstein']);
    expect([splitName('United Kingdom'), splitName('Hesse'), splitName('Covid-19'), splitName('-x')]).toEqual([['United', 'Kingdom'], ['Hesse'], ['Covid-19'], ['-x']]);
    // Other texts keep their lines, and so the stories that have them their sizes.
    expect(splitLines('Schleswig-Holstein', (line) => line.length)).toEqual(['Schleswig-Holstein']);
    expect([400, 150, 10].map((room) => nameFit('Schleswig-Holstein', room))).toEqual([{ font: 28 }, { font: 28, lines: 2 }, { font: 18 }]);
    const landscape = getRegion('ch/cantons/BL')!;
    expect((['small', 'normal', 'large'] as const).map((size) => regionNameFit(landscape.name, landscape, size).lines)).toEqual([undefined, undefined, undefined]);
  });

  it('is this for the countries of Western Europe', () => {
    expect(fits()).toEqual({
      PT: [18, 1], ES: [28, 1], FR: [28, 1], IE: [28, 1], GB: [28, 2], BE: [22, 1], NL: [18, 1],
      LU: [18, 1], DE: [28, 1], CH: [22, 1], AT: [28, 1], IT: [28, 1], DK: [18, 1],
    });
  });
});

describe('the size of a name when the camera is close', () => {
  const placeOf = (code: string) => getRegion(`western-europe/${code}`)!;

  it('is that of today up to a view of the whole map', () => {
    for (const region of getMap('western-europe')!.regions) {
      for (const size of ['small', 'normal', 'large'] as const) {
        const { font, lines } = regionNameFit(region.name, region, size);
        for (const zoom of [undefined, 0.5, 1]) expect(regionNameFont(region.name, region, lines, size, zoom), region.code).toBe(font);
      }
    }
  });

  it('follows the land as it is drawn, up to 40 px from twice as close', () => {
    expect([1, 1.5, 1.99, 2, 6.5].map((zoom) => nameFont('Switzerland', placeOf('CH').labelRoom, 1, zoom))).toEqual([22, 28, 28, 40, 40]);
    const long = 'The Swiss Confederation and its cantons';
    expect([1, 3, 6.5].map((zoom) => regionNameFont(long, placeOf('CH'), undefined, 'normal', zoom))).toEqual([18, 18, 35]);
  });

  it('goes a step up or down with the size asked for, never under 18', () => {
    const close = (zoom: number) => (['small', 'normal', 'large'] as const).map((size) => regionNameFont('Switzerland', placeOf('CH'), undefined, size, zoom));
    expect([1.5, 6.5].map(close)).toEqual([[22, 28, 36], [28, 40, 52]]);
    expect(regionNameFont('Luxembourg', placeOf('LU'), undefined, 'small', 8)).toBe(18);
  });

  it('is as large as fits on the land in the close view of a region: every name but that of a country under 2 times lies on it', () => {
    const close = getMap('western-europe')!.regions.filter((region) => region.close!.zoom >= 2);
    expect(Object.fromEntries(close.map((region) => [region.code, regionNameFont(region.name, region, undefined, 'normal', region.close!.zoom)]))).toEqual({ PT: 32, IE: 40, BE: 40, NL: 40, LU: 23, CH: 40, AT: 40, DK: 40 });
    for (const region of close) expect(labelsFitLand(region, { text: region.name }, undefined, undefined, region.close!.zoom), region.code).toBe(true);
  });

  it('keeps the label on its anchor, except where a step in the border leaves too little room', () => {
    for (const region of getMap('western-europe')!.regions) {
      expect(labelHeight(region), region.code).toBe(region.anchor.y);
      if (region.code !== 'PT') expect(labelHeight(region, region.close!.zoom), region.code).toBeCloseTo(region.anchor.y);
    }
    const portugal = placeOf('PT');
    expect((portugal.anchor.y - labelHeight(portugal, portugal.close!.zoom)) * portugal.close!.zoom).toBeCloseTo(18, 0);
  });

  it('brings the name of Luxembourg onto its country from where it fits', () => {
    const below = (zoom: number, text = 'Luxembourg') => isLabelBelow(placeOf('LU'), { text }, zoom);
    expect([1, 6, 7, 7.5, 8].map((zoom) => below(zoom))).toEqual([true, true, true, false, false]);
    expect(below(1, 'LU')).toBe(true);
    expect(below(2, 'LU')).toBe(false);
    expect(isLabelBelow(placeOf('CH'), { text: 'Switzerland' }, 1)).toBe(false);
  });

  it('says whether the labels fit, at the size they have then', () => {
    const switzerland = (zoom?: number) => labelsFitLand(placeOf('CH'), { text: 'Switzerland' }, { text: '41 M EUR' }, undefined, zoom);
    expect([switzerland(), switzerland(1), switzerland(6.5)]).toEqual([false, false, true]);
  });
});

describe('the boxes of labels', () => {
  const labelsOf = (region: InlineMapRegion) => {
    const elements = mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [region] } });
    const { boxes } = regionLayout(elements[1]!, elements);
    return elements.slice(2).map(({ id, content }) => ({ lines: content.kind === 'text' ? content.lines : undefined, box: boxes[id]!, font: textFont(boxes[id]!.height, content.kind === 'text' ? content.lines : undefined) }));
  };

  it('have the height of the type that is drawn in them, also on two lines', () => {
    expect(labelsOf({ code: 'BE' })[0]!.font).toBeCloseTo(22, 0);
    const [uk] = labelsOf({ code: 'GB' });
    expect(uk!.lines).toBe(2);
    expect(uk!.font).toBeCloseTo(28, 0);
    expect(uk!.box.height).toBe(81);
  });

  it('make the figure smaller along with the name', () => {
    const [name, figure] = labelsOf({ code: 'DK', figure: '74' });
    expect(name!.font).toBeCloseTo(18, 0);
    expect(figure!.box.height / 70).toBeCloseTo(18 / 28);
    expect(figure!.box.y).toBeLessThan(name!.box.y + name!.box.height);
  });

  it('follow the words that are there: a code and a name of your own', () => {
    expect(labelsOf({ code: 'DK', names: 'code' })[0]!.font).toBeCloseTo(28, 0);
    expect(labelsOf({ code: 'LU', names: 'code' })[0]!.font).toBeCloseTo(18, 0);
    expect(labelsOf({ code: 'FR', name: 'France and all its overseas regions' })[0]).toMatchObject({ lines: 2 });
  });

  it('stand under a region that is set so, centred on it, name over figure, at every size of the map', () => {
    const { box } = getRegion('western-europe/LU')!;
    expect(getMap('western-europe')!.regions.filter(({ labelSide }) => labelSide === 'below').map(({ code }) => code)).toEqual(['LU']);
    for (const region of [{ code: 'LU' }, { code: 'LU', names: 'code' }, { code: 'LU', figure: '41' }] satisfies InlineMapRegion[]) {
      const elements = mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [region] } });
      for (const scale of [1, 0.5]) {
        const world = resolveWorldStates(elements, withChildren(elements, { europe: { x: 100, y: 50, width: 1920 * scale, height: 1080 * scale, opacity: 1 } }));
        const [country, name, figure] = [world['europe-lu']!, world['europe-lu-name']!, world['europe-lu-figure']];
        expect(country.width).toBeCloseTo(box.width * scale);
        expect(name.x + name.width / 2).toBeCloseTo(country.x + country.width / 2);
        expect(name.y).toBeCloseTo(country.y + country.height + 2 * scale);
        expect(textFont(name.height)).toBeCloseTo(18 * scale, 0);
        if (figure) {
          expect(figure.x + figure.width / 2).toBeCloseTo(country.x + country.width / 2);
          expect(figure.y).toBeGreaterThan(name.y);
        }
      }
    }
  });
});
