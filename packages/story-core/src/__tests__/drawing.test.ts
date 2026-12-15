import { describe, expect, it } from 'vitest';
import { drawingContentSchema, drawingReveal, scopedGradientId } from '../drawing';
import { elementSchema } from '../validate';

const shelf = {
  kind: 'drawing',
  width: 400,
  height: 300,
  gradients: [{ id: 'wood', kind: 'linear', stops: [{ offset: 0, color: '#c08457' }, { offset: 1, color: 'tone:accent' }] }],
  parts: [
    { tag: 'rect', attrs: { x: 10, y: 200, width: 380, height: 20, rx: 4, fill: 'url(#wood)' } },
    { tag: 'g', attrs: { transform: 'translate(20 40)' }, children: [{ tag: 'circle', attrs: { cx: 30, cy: 30, r: 24, fill: 'tone:primary' } }] },
    { tag: 'path', attrs: { d: 'M10 10 L390 10', fill: 'none', stroke: '#94a3b8', strokeWidth: 6, strokeLinecap: 'round' } },
    { tag: 'text', attrs: { x: 200, y: 280, fontSize: 32, fontWeight: 700, textAnchor: 'middle', fill: '#0f172a' }, text: 'Aisle 4' },
  ],
};

describe('drawing content', () => {
  it('accepts shapes, groups, lines, words and gradients of its own', () => {
    expect(drawingContentSchema.safeParse(shelf).success).toBe(true);
    expect(elementSchema.safeParse({ id: 'shelf', content: shelf, look: { surface: 'none' } }).success).toBe(true);
  });

  it.each([
    ['a tag outside the list', { tag: 'foreignObject' }],
    ['an attribute outside the list', { tag: 'rect', attrs: { onClick: 'x' } }],
    ['a link to another page', { tag: 'rect', attrs: { fill: 'url(https://x.test/a.svg)' } }],
    ['script in path data', { tag: 'path', attrs: { d: 'javascript:alert(1)' } }],
    ['a style string', { tag: 'rect', attrs: { style: 'fill:red' } }],
    ['children on a shape', { tag: 'rect', children: [{ tag: 'circle' }] }],
    ['a link to a gradient it does not have', { tag: 'rect', attrs: { fill: 'url(#glass)' } }],
  ])('refuses %s', (_name, part) => {
    expect(drawingContentSchema.safeParse({ ...shelf, parts: [part] }).success).toBe(false);
  });

  it('refuses a drawing with too many parts', () => {
    const parts = Array.from({ length: 401 }, () => ({ tag: 'circle', attrs: { r: 1 } }));
    expect(drawingContentSchema.safeParse({ ...shelf, parts }).success).toBe(false);
  });

  it('brings its parts in one after another', () => {
    expect(drawingReveal(4, 0)).toEqual([0, 0, 0, 0]);
    expect(drawingReveal(4, 0.375)).toEqual([1, 0.5, 0, 0]);
    expect(drawingReveal(4, 1)).toEqual([1, 1, 1, 1]);
  });

  it('gives gradient ids the element id in front', () => {
    expect(scopedGradientId('shelf 1', 'wood')).toBe('shelf-1--wood');
  });
});
