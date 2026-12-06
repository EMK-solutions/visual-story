import { describe, expect, it } from 'vitest';
import { measureLayout } from '../layout';

describe('measureLayout', () => {
  it('centers a sized child in a grid cell', () => {
    const states = measureLayout({
      display: 'grid',
      box: { x: 0, y: 0, width: 300, height: 100 },
      columns: [100, 100, 100],
      rows: [100],
      children: [{ id: 'icon', width: 40, height: 40 }],
    });
    expect(states.icon).toEqual({ x: 30, y: 30, width: 40, height: 40, opacity: 1 });
  });

  it('shares leftover space across fr tracks', () => {
    const states = measureLayout({
      display: 'grid',
      box: { x: 10, y: 0, width: 340, height: 50 },
      columns: [100, { fr: 1 }, { fr: 1 }],
      rows: [50],
      gap: 20,
      children: [
        { id: 'fixed' },
        { id: 'left' },
        { id: 'right' },
      ],
    });
    expect(states.fixed).toMatchObject({ x: 10, width: 100 });
    expect(states.left?.width).toBeCloseTo(100);
    expect(states.right?.x).toBeCloseTo(states.left!.x + states.left!.width + 20);
    expect(states.right?.width).toBeCloseTo(100);
  });

  it('centers a column of children in a flex frame', () => {
    const states = measureLayout({
      display: 'flex',
      direction: 'column',
      justify: 'center',
      align: 'center',
      gap: 10,
      box: { x: 0, y: 0, width: 200, height: 200 },
      children: [
        { id: 'icon', width: 40, height: 40 },
        { id: 'label', width: 80, height: 20 },
      ],
    });
    expect(states.icon).toEqual({ x: 80, y: 65, width: 40, height: 40, opacity: 1 });
    expect(states.label).toEqual({ x: 60, y: 115, width: 80, height: 20, opacity: 1 });
  });

  it('keeps an explicit row when another row is empty', () => {
    const states = measureLayout({
      display: 'grid',
      box: { x: 0, y: 0, width: 100, height: 230 },
      columns: [100],
      rows: [100, 100],
      gap: 30,
      children: [{ id: 'second', row: 2, column: 1 }],
    });
    expect(states.second?.y).toBe(130);
  });
});
