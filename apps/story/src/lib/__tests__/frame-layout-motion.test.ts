import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseProject, type Project } from '@visual-flow/story-core';
import { frameLayout } from '../frame-layout';
import { frameMotion } from '../frame-motion';
import { keySnapshotIds, type FrameOrigin } from '../frame-origins';

const camera = { x: 0, y: 0, width: 1920, height: 1080 };

const free = (snapshot: Record<string, unknown>, elements: unknown[] = []): FrameOrigin => ({ mode: 'free', scene: 1, sceneTitle: 'Board', source: { snapshot: { camera, ...snapshot }, elements } });

describe('frameLayout', () => {
  it('names a built-in layout', () => {
    const layout = frameLayout({ mode: 'layouts', scene: 1, sceneTitle: 'Plans', layout: 'compare', source: {} });
    expect(layout?.placedBy).toBe('built-in layout');
    expect(layout?.main[0]).toContain('"compare"');
  });

  it('tells arrange from own boxes, by band, and lists panels with their inner layouts', () => {
    const board = {
      id: 'board',
      content: {
        kind: 'panel',
        paper: 'dark',
        width: 1000,
        height: 400,
        children: [
          { id: 'a', content: { kind: 'panel', preset: 'stat', value: 1 } },
          { id: 'b', content: { kind: 'text', text: 'x' }, box: { x: 0, y: 0, width: 10, height: 10 } },
        ],
        arrange: [{ ids: ['a'], layout: 'row' }],
      },
    };
    const layout = frameLayout(
      free(
        {
          arrange: [{ ids: ['board', 'side'], layout: 'grid', columns: 2, area: { x: 80, y: 200, width: 1760, height: 700 } }],
          states: { title: { x: 80, y: 40, width: 900, height: 140, opacity: 1 }, note: { x: 80, y: 950, width: 900, height: 90, opacity: 1 }, hidden: { x: 0, y: 500, width: 10, height: 10, opacity: 0 } },
        },
        [board],
      ),
    );
    expect(layout?.placedBy).toBe('arrange and own boxes');
    expect(layout?.main).toEqual(['arrange: grid of 2 columns of 2 (board, side) in 1760 × 700 at (80, 200)', 'own boxes, title band: title', 'own boxes, footer: note']);
    expect(layout?.panels).toEqual(['panel board (in a cell of the grid): dark paper 1000 × 400; arrange row of 1; 1 by own boxes', '  panel a (in a cell of the row): light paper 0 × 0; preset stat']);
  });

  it('says nothing of a frame without a source', () => {
    expect(frameLayout(undefined)).toBeNull();
    expect(frameLayout({ mode: 'unknown' })).toBeNull();
  });
});

describe('frameMotion', () => {
  const file = path.join(__dirname, '..', '..', '..', 'gallery', 'business', 'roadmap-update', 'l0-gpt-6.2-sol.project.json');
  const project = parseProject(JSON.parse(readFileSync(file, 'utf8'))) as Project;
  const keys = keySnapshotIds(project);

  it('calls the first frame the first, with everything entering', () => {
    const motion = frameMotion(project, keys[0] ?? '');
    expect(motion?.fromId).toBeNull();
    expect(motion?.enters.length).toBeGreaterThan(0);
  });

  it('finds what moves between two frames of the roadmap, and the move into them', () => {
    const all = keys.slice(1).map((key) => frameMotion(project, key));
    expect(all.every((motion) => motion?.move !== null)).toBe(true);
    expect(all.some((motion) => (motion?.moves.length ?? 0) + (motion?.enters.length ?? 0) > 0)).toBe(true);
  });

  it('names no child that comes with its parent', () => {
    const motion = frameMotion(project, keys[0] ?? '');
    const parents = new Map(project.story.elements.map((element) => [element.id, element.parentId]));
    expect(motion?.enters.filter((id) => motion.enters.includes(parents.get(id) ?? ''))).toEqual([]);
  });

  it('reads the reveal the model wrote', () => {
    const motion = frameMotion(project, keys[0] ?? '', free({ reveal: { steps: ['a', 'b', 'c'], enter: 'fade' } }));
    expect(motion?.build).toEqual({ steps: 3, enter: 'fade' });
  });

  it('reads the build the model wrote', () => {
    const motion = frameMotion(project, keys[0] ?? '', free({ build: { steps: ['a', ['b', 'c']], enter: 'grow' } }));
    expect(motion?.build).toEqual({ steps: 2, enter: 'grow' });
  });
});
