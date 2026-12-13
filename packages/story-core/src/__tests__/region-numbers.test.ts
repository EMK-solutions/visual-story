import { describe, expect, it } from 'vitest';
import { DEMO_FRAME, getMap } from '../index';
import type { ElementState } from '../types';
import { overlaps } from '../verbs/free-space';
import { numbersBeside, type RegionNumbersQuery } from '../verbs/region-numbers';
import type { VerbStep } from '../verbs/script';
import { mapStory } from './map-helpers';

const FRAME = DEMO_FRAME;
/** A country that fills 850 × 540 px of a view six times as close. */
const QUERY: RegionNumbersQuery = {
  target: { x: 900, y: 500, width: 850 / 6, height: 540 / 6 },
  window: { x: 800, y: 400, width: 320, height: 180 },
  frame: FRAME,
  sizes: [{ width: 660, height: 350 }],
  side: 'right',
};

const placing = (rest: Partial<RegionNumbersQuery>) => numbersBeside({ ...QUERY, ...rest });

type Box = Pick<ElementState, 'x' | 'y' | 'width' | 'height'>;
const onFrame = (box: Box, view: Box): Box => {
  const by = FRAME.designWidth / view.width;
  return { x: (box.x - view.x) * by, y: (box.y - view.y) * by, width: box.width * by, height: box.height * by };
};
/** Country and numbers in frame pixels. */
function placed(rest: Partial<RegionNumbersQuery>): { country: Box; numbers: Box[]; window: Box } {
  const query = { ...QUERY, ...rest };
  const found = numbersBeside(query)!;
  return { country: onFrame(query.target, found.window), numbers: found.boxes.map((box) => onFrame(box, found.window)), window: found.window };
}
const right = ({ x, width }: Box): number => x + width;
const bottom = ({ y, height }: Box): number => y + height;

describe('numbers beside a country', () => {
  it.each([1, 2, 3])('stand in a column, %i of them, all as wide as the widest and centred with the country', (count) => {
    const sizes = [{ width: 660, height: 350 }, { width: 500, height: 350 }, { width: 420, height: 268 }].slice(0, count);
    const { country, numbers, window } = placed({ sizes });
    expect(window.width).toBe(320);
    expect(numbers).toHaveLength(count);
    for (const box of numbers) {
      expect(box.x - right(country)).toBeCloseTo(96);
      expect(box.width).toBeCloseTo(numbers[0]!.width);
    }
    const scale = numbers[0]!.width / 660;
    sizes.forEach(({ height }, index) => expect(numbers[index]!.height).toBeCloseTo(height * scale));
    numbers.slice(1).forEach((box, index) => expect(box.y - bottom(numbers[index]!)).toBeCloseTo(48 * scale));
    expect(country.x).toBeCloseTo(1920 - right(numbers[0]!));
    expect(country.y + country.height / 2).toBeCloseTo(540);
    expect((numbers[0]!.y + bottom(numbers.at(-1)!)) / 2).toBeCloseTo(540);
    expect(numbers[0]!.y).toBeGreaterThanOrEqual(76 - 1e-6);
    if (count < 3) expect(scale).toBeCloseTo(1);
  });

  it('stand on the left as they do on the right', () => {
    const [onRight, onLeft] = [placed({}), placed({ side: 'left' })];
    expect(onLeft.country.x - right(onLeft.numbers[0]!)).toBeCloseTo(96);
    expect(onLeft.numbers[0]!.x).toBeCloseTo(onRight.country.x);
  });

  it('get smaller where the country is wide, but not under half their size', () => {
    const wide = (width: number): Partial<RegionNumbersQuery> => ({ target: { ...QUERY.target, width: width / 6 } });
    const { country, numbers } = placed(wide(1200));
    expect(country.x).toBeCloseTo(96);
    expect(right(numbers[0]!)).toBeCloseTo(1824);
    expect(placing(wide(1300))).toBeDefined();
    expect(placing(wide(1310))).toBeUndefined();
  });
});

describe('every country at half the view', () => {
  const regions = getMap('western-europe')!.regions.map(({ code }) => code);
  const stats = ['a', 'b', 'c'].map((id) => ({ id, content: { kind: 'stat' as const, value: 412.5, label: 'Revenue, M EUR', suffix: ' %', decimals: 1 } }));

  it.each(regions.flatMap((code) => (['right', 'left'] as const).map((side) => [code, side] as const)))('%s has room for one to three numbers on the %s', (code, revealAt) => {
    for (const count of [1, 2, 3]) {
      const reveal = ['a', 'b', 'c'].slice(0, count);
      const step: VerbStep = { verb: 'zoom', into: `europe-${code.toLowerCase()}`, reveal, revealAt, line: 'Closer.' };
      const story = mapStory([step], regions, stats);
      const view = story.snapshots.at(-1)!.camera!;
      const world = story.world(-1);
      const country = onFrame(world[`europe-${code.toLowerCase()}`]!, view);
      const boxes = reveal.map((id) => onFrame(world[id]!, view));
      for (const box of [country, ...boxes]) {
        expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
        expect(right(box)).toBeLessThanOrEqual(1920);
        expect(bottom(box)).toBeLessThanOrEqual(1080);
      }
      for (const box of boxes) expect(overlaps(box, country)).toBe(false);
    }
  });
});
