import { describe, expect, it } from 'vitest';
import type { Element } from '@visual-flow/story-core';
import { insideDepths } from '../inside-layer';

const element = (id: string, content: Element['content'], parentId?: string): Element => ({ id, content, ...(parentId ? { parentId } : {}) });
const panel = element('panel', { kind: 'shape', shape: 'rounded' });
const lake = element('lake', { kind: 'drawing', width: 640, height: 400, parts: [] });
const chip = element('chip', { kind: 'chip', text: 'Total' });
const icon = element('icon', { kind: 'icon', icon: 'lucide:search', shape: 'circle' });

describe('insideDepths', () => {
  it('counts the backdrops an item lies inside: a drawing and a chip on a panel are above it', () => {
    const boxes = {
      panel: { x: 100, y: 100, width: 1700, height: 880 },
      lake: { x: 400, y: 300, width: 990, height: 620 },
      chip: { x: 1450, y: 300, width: 300, height: 100 },
      icon: { x: 20, y: 20, width: 60, height: 60 },
    };
    const depths = insideDepths([panel, lake, chip, icon], boxes);
    expect(depths.get('lake')).toBe(1);
    expect(depths.get('chip')).toBe(1);
    expect(depths.has('icon')).toBe(false);
    expect(depths.has('panel')).toBe(false);
  });

  it('stacks a chip on a drawing on a panel', () => {
    const boxes = { panel: { x: 0, y: 0, width: 1000, height: 1000 }, lake: { x: 100, y: 100, width: 600, height: 600 }, chip: { x: 200, y: 200, width: 100, height: 50 } };
    const depths = insideDepths([panel, lake, chip], boxes);
    expect(depths.get('lake')).toBe(1);
    expect(depths.get('chip')).toBe(2);
  });

  it('leaves hidden backdrops, boxes of one size and children of other parents alone', () => {
    const child = element('child', { kind: 'chip', text: 'x' }, 'card');
    const twin = element('twin', { kind: 'shape', shape: 'rect' });
    const boxes = {
      panel: { x: 0, y: 0, width: 1000, height: 1000, opacity: 0 },
      lake: { x: 100, y: 100, width: 600, height: 600 },
      twin: { x: 100, y: 100, width: 600, height: 600 },
      child: { x: 200, y: 200, width: 100, height: 50 },
    };
    const depths = insideDepths([panel, lake, twin, child], boxes);
    expect(depths.has('lake')).toBe(false);
    expect(depths.has('twin')).toBe(false);
    expect(depths.has('child')).toBe(false);
  });
});
