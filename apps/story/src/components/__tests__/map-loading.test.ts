import { compileScript, type Project } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../Stage';
import { StoryViewer } from '../StoryViewer';
import { requestOutlines } from '../use-map-outlines';

/** The maps that count as loaded, so that each test can start without any. */
const loaded = vi.hoisted(() => new Set<string>());

vi.mock('@visual-flow/story-maps', async (importOriginal) => {
  const maps = await importOriginal<typeof import('@visual-flow/story-maps')>();
  return {
    outlinesOf: (id: string) => (loaded.has(id) ? maps.outlinesOf(id) : undefined),
    loadOutlines: vi.fn(async (id: string) => {
      const outlines = await maps.loadOutlines(id);
      loaded.add(id);
      return outlines;
    }),
  };
});

const storyOf = (content: { kind: 'map'; map: string; regions: string[] } | { kind: 'text'; text: string }): Project =>
  compileScript({ id: 'test', elements: [{ id: 'one', content }], start: { show: ['one'], line: 'Here it is.' }, scenes: [{ title: 'Scene', steps: [{ verb: 'focus', on: 'one', line: 'Look.' }] }] });
const MAP = storyOf({ kind: 'map', map: 'western-europe', regions: ['FR'] });
const TEXT = storyOf({ kind: 'text', text: 'Hello' });

const stage = (project: Project, timeSeconds: number): string => renderToStaticMarkup(createElement(Stage, { project, timeSeconds }));

/** Whether each control of the viewer waits. The marks on the strip are not among them: a jump before the map is there keeps its time. */
function waiting(project: Project): Record<string, boolean> {
  const html = renderToStaticMarkup(createElement(StoryViewer, { project }));
  const waits = (pattern: RegExp): boolean => / disabled=""/.test(pattern.exec(html)?.[0] ?? expect.fail(`no ${pattern}`));
  return {
    back: waits(/<button[^>]*aria-label="Previous key snapshot"[^>]*>/),
    play: waits(/<button[^>]*>Play</),
    forward: waits(/<button[^>]*aria-label="Next key snapshot"[^>]*>/),
    restart: waits(/<button[^>]*>Restart</),
    time: waits(/<input[^>]*aria-label="Time"[^>]*>/),
  };
}
const all = (value: boolean) => ({ back: value, play: value, forward: value, restart: value, time: value });

beforeEach(() => {
  loaded.clear();
  vi.mocked(loadOutlines).mockClear();
});

describe('a story with a map', () => {
  it('shows no element before its outlines are there, at any time', () => {
    for (const time of [0, 2]) {
      expect(stage(MAP, time)).toContain('Loading the map…');
      expect(stage(MAP, time)).not.toContain('data-element-id');
    }
  });

  it('is drawn at the asked time once they are', async () => {
    requestOutlines(['western-europe']);
    await vi.waitFor(() => expect(stage(MAP, 2)).toContain('data-element-id="one"'));
    expect(stage(MAP, 2)).not.toContain('Loading the map…');
  });

  it('keeps the controls of the viewer waiting until then', async () => {
    expect(waiting(MAP)).toEqual(all(true));
    requestOutlines(['western-europe']);
    await vi.waitFor(() => expect(waiting(MAP)).toEqual(all(false)));
  });

  it('says so when they cannot be loaded, and offers another try', async () => {
    vi.mocked(loadOutlines).mockRejectedValueOnce(new Error('offline'));
    requestOutlines(['western-europe']);
    await vi.waitFor(() => expect(stage(MAP, 0)).toContain('The map could not be loaded.'));
    expect(stage(MAP, 0)).toMatch(/<button[^>]*>Try again</);
    expect(waiting(MAP)).toEqual(all(true));
    // In the ink of the stage, so that the button is seen on a light one too.
    expect(stage(MAP, 0)).toMatch(/color:#e2e8f0.*background:#f8fafc;color:#0b1220/);
    expect(stage({ ...MAP, theme: { palette: {}, background: '#f8fafc' } }, 0)).toMatch(/color:#334155.*background:#0f172a;color:#f8fafc/);
    requestOutlines(['western-europe']);
    expect(stage(MAP, 0)).toContain('Loading the map…');
    await vi.waitFor(() => expect(stage(MAP, 0)).toContain('data-element-id="one"'));
  });
});

describe('a story without a map', () => {
  it('is drawn at once, and asks for nothing', () => {
    expect(stage(TEXT, 0)).toContain('data-element-id="one"');
    expect(waiting(TEXT)).toEqual(all(false));
    expect(loadOutlines).not.toHaveBeenCalled();
  });
});
