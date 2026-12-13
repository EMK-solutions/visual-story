import { describe, expect, it } from 'vitest';
import { getMap, getRegion, nameFit, nameFont, regionNameFit, resolveWorldStates, textFont } from '../index';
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

  it('is this for the countries of Western Europe', () => {
    expect(fits()).toEqual({
      PT: [18, 1], ES: [28, 1], FR: [28, 1], IE: [28, 1], GB: [28, 2], BE: [22, 1], NL: [18, 1],
      LU: [18, 1], DE: [28, 1], CH: [22, 1], AT: [28, 1], IT: [28, 1], DK: [18, 1],
    });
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
