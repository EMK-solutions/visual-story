import { describe, expect, it } from 'vitest';
import type { Ring } from '../geometry';
import { simplifyDetailed, simplifyTogether } from '../outlines';

/** From top to bottom, with three corners of about 0.3 square units, which only the fine level keeps. */
const BORDER: Ring = [[100, 0], [100.0123, 20], [100.611, 21], [100, 22], [100, 50], [100.333, 51], [100, 52], [100, 100]];
const LEFT: Ring = [[0, 0], ...BORDER, [0, 100], [0, 52], [0.456, 51], [0, 50]];
/** Its right side has the same corners, and belongs to no fine shape. */
const RIGHT: Ring = [[200, 0], [200, 50], [200.444, 51], [200, 52], [200, 100], ...[...BORDER].reverse()];
const DETAIL = { coarse: 0.8, fine: 0.05 };
const SHAPES = { left: [LEFT], right: [RIGHT] };

const on = (ring: Ring | undefined, from: number, to: number): string[] => (ring ?? []).filter(([x]) => x >= from && x <= to).map(String).sort();

describe('simplifyDetailed', () => {
  const { left, right } = simplifyDetailed(SHAPES, new Set(['left']), DETAIL);

  it('keeps more corners on every line of a fine shape, the same ones in its neighbour', () => {
    const shared = on(left?.[0], 90, 110);
    expect(shared).toEqual(on(right?.[0], 90, 110));
    expect(shared).toContain('100.61,21');
    expect(on(left?.[0], 0, 10)).toContain('0.46,51');
    expect(on(simplifyTogether(SHAPES, DETAIL.coarse).left?.[0], 90, 110).length).toBeLessThan(shared.length);
  });

  it('leaves the other lines as coarse as they are', () => {
    expect(on(right?.[0], 190, 210)).toEqual(['200,0', '200,100']);
  });

  it('is the coarse level when no shape is fine, apart from the ends of lines', () => {
    expect(simplifyDetailed(SHAPES, new Set(), DETAIL)).toEqual(simplifyTogether(SHAPES, DETAIL.coarse));
  });

  it('keeps an empty shape empty', () => {
    expect(simplifyDetailed({ ...SHAPES, none: [] }, new Set(['left', 'none']), DETAIL).none).toEqual([]);
  });
});
