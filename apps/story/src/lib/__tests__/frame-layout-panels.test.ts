import { describe, expect, it } from 'vitest';
import { frameLayout } from '../frame-layout';
import type { FrameOrigin } from '../frame-origins';

/** The inspector's lines about panel types (TM P8.8; P8.10 adds `type` and `sizing` on the panels). */

const free = (snapshot: Record<string, unknown>): FrameOrigin => ({ mode: 'free', scene: 1, sceneTitle: 'Teams', source: { snapshot, elements: [] } });

describe('frameLayout and panel types', () => {
  it('lists the panels a picture draws as another type', () => {
    expect(frameLayout(free({ types: { a: 'bar', team: 'tile' } }))?.main).toContain('types: a bar, team tile');
  });

  it('names a panel\'s type and its sizing after the paper and the preset (TM P8.10)', () => {
    const panel = { id: 'a', content: { kind: 'panel', type: 'card', width: 480, height: 360, paper: 'dark', preset: 'figure', sizing: { width: 'hug', height: 'fill', match: 'teams' } } };
    const origin: FrameOrigin = { mode: 'free', scene: 1, sceneTitle: 'Teams', source: { snapshot: {}, elements: [panel] } };
    expect(frameLayout(origin)?.panels).toEqual(['panel a (placed by its own box): dark paper 480 × 360; type card; preset figure; sizing width hug, height fill, match teams']);
  });

  it('writes a share as its number', () => {
    const panel = { id: 'a', content: { kind: 'panel', type: 'generic', width: 600, height: 400, sizing: { width: 0.6 } } };
    const origin: FrameOrigin = { mode: 'free', scene: 1, sceneTitle: 'Teams', source: { snapshot: {}, elements: [panel] } };
    expect(frameLayout(origin)?.panels[0]).toContain('; sizing width 0.6');
  });

  it('gives a panel without paper its type\'s paper (TM P8.fix, N11)', () => {
    const lineOf = (type: string): string | undefined => {
      const panel = { id: 'a', content: { kind: 'panel', type, width: 600, height: 400 } };
      return frameLayout({ mode: 'free', scene: 1, sceneTitle: 'Teams', source: { snapshot: {}, elements: [panel] } })?.panels[0];
    };
    expect(lineOf('card')).toContain(': dark paper 600 × 400');
    expect(lineOf('note')).toContain(': light paper 600 × 400');
    expect(lineOf('box')).toContain(': light paper 600 × 400');
  });

  it('has no types line without `types`', () => {
    expect(frameLayout(free({}))?.main.some((line) => line.startsWith('types:'))).toBe(false);
  });
});
