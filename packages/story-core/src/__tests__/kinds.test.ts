import { describe, expect, it } from 'vitest';
import { KIND_REGISTRY, isCardContent, isStrokeContent, kindIcon, kindTitle } from '../kinds';
import { DEMO_FRAME, type Element } from '../types';
import { entrySize, isCard } from '../verbs/common';

const camera = { x: 0, y: 0, width: DEMO_FRAME.designWidth, height: DEMO_FRAME.designHeight };

describe('kind registry', () => {
  it('keeps the base sizes the verbs used before the registry', () => {
    const element: Element = { id: 'a', content: { kind: 'icon-label', icon: 'lucide:users', label: 'Team' } };
    expect(entrySize(element, camera, DEMO_FRAME)).toEqual({ width: 440, height: 140 });
    expect(KIND_REGISTRY.detail.baseSize).toEqual({ width: 960, height: 460 });
    expect(KIND_REGISTRY.connector.baseSize).toEqual({ width: 0, height: 0 });
  });

  it('marks the card kinds that never shrink', () => {
    const cards = Object.entries(KIND_REGISTRY)
      .filter(([, spec]) => spec.isCard)
      .map(([kind]) => kind)
      .sort();
    expect(cards).toEqual(['card', 'chapter', 'chip', 'copy', 'detail', 'group', 'icon-label', 'lane', 'legend', 'list', 'plate', 'stat']);
    expect(isCard({ id: 'i', content: { kind: 'icon', icon: 'lucide:x' } })).toBe(false);
  });

  it('marks connectors and paths as strokes', () => {
    expect(isStrokeContent({ kind: 'connector', fromId: 'a', toId: 'b' })).toBe(true);
    expect(isStrokeContent({ kind: 'path', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] })).toBe(true);
    expect(isCardContent({ kind: 'text', text: 'Hi' })).toBe(false);
  });

  it('reads titles and icons per kind', () => {
    expect(kindTitle({ kind: 'detail', icon: 'lucide:a', title: 'Plan', body: 'b' })).toBe('Plan');
    expect(kindIcon({ kind: 'chapter', icon: 'lucide:a', label: 'l', title: 't', body: 'b' })).toBe('lucide:a');
    expect(kindIcon({ kind: 'copy', title: 't', body: 'b' })).toBe('');
    expect(kindTitle({ kind: 'plate' })).toBe('');
  });
});
