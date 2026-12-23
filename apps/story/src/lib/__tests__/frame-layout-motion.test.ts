import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseProject, type Project, type Snapshot } from '@visual-flow/story-core';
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

  it('finds the bands of a vertical frame that is written without a camera', () => {
    const states = { title: { x: 0, y: 40, width: 900, height: 140 }, card: { x: 0, y: 1200, width: 900, height: 140 }, note: { x: 0, y: 1750, width: 900, height: 90 } };
    const origin = free({ camera: undefined, states });
    expect(frameLayout(origin, { y: 0, height: 1920 })?.main).toEqual(['own boxes, title band: title', 'own boxes, body: card', 'own boxes, footer: note']);
    // A picture of the speaker alone has the view of its neighbour, which may lie elsewhere.
    expect(frameLayout(origin, { y: 1000, height: 1080 })?.main[0]).toBe('own boxes, title band: title');
    expect(frameLayout(origin, { y: 1000, height: 1080 })?.main[1]).toBe('own boxes, body: card, note');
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

describe('the camera between two layouts', () => {
  const file = path.join(__dirname, '..', '..', '..', 'frame-areas', 'speaker', 'speaker-split-content.project.json');
  const story = parseProject(JSON.parse(readFileSync(file, 'utf8'))) as Project;
  const [from = '', to = ''] = keySnapshotIds(story);
  const beside: Partial<Snapshot> = { staging: { kind: 'beside', side: 'left' } };
  /** What the camera does between the first two key pictures with these layouts and cameras. */
  const cameraOf = (first: Partial<Snapshot>, second: Partial<Snapshot>) => {
    const change: Record<string, Partial<Snapshot>> = { [from]: first, [to]: second };
    const snapshots = story.story.snapshots.map((one) => (change[one.id] ? { ...one, camera: undefined, staging: undefined, ...change[one.id] } : one));
    return frameMotion({ ...story, story: { ...story.story, snapshots } }, to)?.camera;
  };

  it('is still when the content only gets more room, or gives it back', () => {
    expect(cameraOf(beside, {})).toBe('still');
    expect(cameraOf({}, beside)).toBe('still');
    expect(cameraOf(beside, { staging: { kind: 'speaker' } })).toBe('still');
  });

  it('zooms when the scale changes, and pans when the window goes elsewhere', () => {
    expect(cameraOf(beside, { camera: { x: 0, y: 0, width: 960, height: 540 } })).toBe('zooms in');
    expect(cameraOf(beside, { camera: { x: 0, y: 0, width: 3840, height: 2160 } })).toBe('zooms out');
    expect(cameraOf(beside, { camera: { x: 900, y: 0, width: 1920, height: 1080 } })).toBe('pans');
  });

  it('reads the written cameras of two pictures with one layout', () => {
    expect(cameraOf({ ...beside, camera: { x: 0, y: 0, width: 1152, height: 1080 } }, { ...beside, camera: { x: 0, y: 0, width: 576, height: 540 } })).toBe('zooms in');
    expect(cameraOf(beside, beside)).toBe('still');
  });
});
