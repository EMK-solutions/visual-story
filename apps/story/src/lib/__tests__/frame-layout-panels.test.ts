import { describe, expect, it } from 'vitest';
import { frameLayout } from '../frame-layout';
import type { FrameOrigin } from '../frame-origins';

/** The inspector's lines about panel types (TM P8.8; P8.10 adds `type` and `sizing` on the panels). */

const free = (snapshot: Record<string, unknown>): FrameOrigin => ({ mode: 'free', scene: 1, sceneTitle: 'Teams', source: { snapshot, elements: [] } });

describe('frameLayout and panel types', () => {
  it('lists the panels a picture draws as another type', () => {
    expect(frameLayout(free({ types: { a: 'bar', team: 'tile' } }))?.main).toContain('types: a bar, team tile');
  });

  it('has no types line without `types`', () => {
    expect(frameLayout(free({}))?.main.some((line) => line.startsWith('types:'))).toBe(false);
  });
});
