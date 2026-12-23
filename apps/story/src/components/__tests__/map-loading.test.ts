import { compileScript, projectDuration, resolveTimeline, type OutlineDetail, type Project } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../Stage';
import { StoryViewer } from '../StoryViewer';
import { requestOutlines } from '../use-map-outlines';

/** The files that count as loaded, so that each test can start without any. */
const loaded = vi.hoisted(() => new Set<string>());

vi.mock('@visual-flow/story-maps', async (importOriginal) => {
  const maps = await importOriginal<typeof import('@visual-flow/story-maps')>();
  return {
    bordersOf: maps.bordersOf,
    sharedBorders: maps.sharedBorders,
    outlinesOf: (id: string, detail?: OutlineDetail) => (loaded.has(`${id} ${detail}`) ? maps.outlinesOf(id, detail) : undefined),
    loadOutlines: vi.fn(async (id: string, detail?: OutlineDetail) => {
      const outlines = await maps.loadOutlines(id, detail);
      loaded.add(`${id} ${detail}`);
      return outlines;
    }),
  };
});

const storyOf = (content: { kind: 'map'; map: string; regions: string[] } | { kind: 'text'; text: string }): Project =>
  compileScript({ id: 'test', elements: [{ id: 'one', content }], start: { show: ['one'], line: 'Here it is.' }, scenes: [{ title: 'Scene', steps: [{ verb: 'focus', on: 'one', line: 'Look.' }] }] });
const MAP = storyOf({ kind: 'map', map: 'western-europe', regions: ['FR'] });
/** Goes into Switzerland, so it needs the fine outlines. */
const CLOSE = compileScript({
  id: 'close',
  elements: [{ id: 'one', content: { kind: 'map', map: 'western-europe', regions: ['CH'] } }],
  start: { show: ['one'], line: 'Here it is.' },
  scenes: [{ title: 'Scene', steps: [{ verb: 'zoom', into: 'one-ch', raise: 'none', line: 'Closer.' }] }],
});
const COARSE = [{ mapId: 'western-europe', detail: 'coarse' }] as const;
const FINE = [{ mapId: 'western-europe', detail: 'fine' }] as const;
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

  it('has the font and the shape of the project on its waiting stage', () => {
    const html = stage(MAP, 0).replaceAll('&#x27;', "'");
    expect(html).toContain('Loading the map…');
    expect(/<div [^>]*data-testid="stage"[^>]*>/.exec(html)?.[0]).toMatch(/--stage-ratio:16 \/ 9;.*font-family:'Inter Variable'/);
  });

  it('is drawn at the asked time once they are', async () => {
    requestOutlines(COARSE);
    await vi.waitFor(() => expect(stage(MAP, 2)).toContain('data-element-id="one"'));
    expect(stage(MAP, 2)).not.toContain('Loading the map…');
  });

  it('keeps the controls of the viewer waiting until then', async () => {
    expect(waiting(MAP)).toEqual(all(true));
    requestOutlines(COARSE);
    await vi.waitFor(() => expect(waiting(MAP)).toEqual(all(false)));
  });

  it('says so when they cannot be loaded, and offers another try', async () => {
    vi.mocked(loadOutlines).mockRejectedValueOnce(new Error('offline'));
    requestOutlines(COARSE);
    await vi.waitFor(() => expect(stage(MAP, 0)).toContain('The map could not be loaded.'));
    expect(stage(MAP, 0)).toMatch(/<button[^>]*>Try again</);
    expect(waiting(MAP)).toEqual(all(true));
    // In the ink of the stage, so that the button is seen on a light one too.
    expect(stage(MAP, 0)).toMatch(/color:#e2e8f0.*background:#f8fafc;color:#0b1220/);
    expect(stage({ ...MAP, theme: { palette: {}, background: '#f8fafc' } }, 0)).toMatch(/color:#334155.*background:#0f172a;color:#f8fafc/);
    requestOutlines(COARSE);
    expect(stage(MAP, 0)).toContain('Loading the map…');
    await vi.waitFor(() => expect(stage(MAP, 0)).toContain('data-element-id="one"'));
  });
});

describe('a story that goes close to a country', () => {
  const inZoom = (): number => {
    const move = resolveTimeline(CLOSE).segments.find(({ kind }) => kind === 'transition')!;
    return move.startSeconds + move.durationSeconds * 0.7;
  };
  /** The number of corners of Switzerland as drawn. */
  const corners = (html: string, id: string): number => {
    const part = html.split('<article ').find((each) => each.includes(`data-element-id="${id}"`)) ?? '';
    return (/<path d="([^"]*)"/.exec(part)?.[1] ?? '').split('L').length;
  };

  it('waits for the fine outlines, asks for them once and never for the coarse ones', async () => {
    expect(stage(CLOSE, inZoom())).toContain('Loading the map…');
    requestOutlines(FINE);
    await vi.waitFor(() => expect(stage(CLOSE, inZoom())).toContain('data-element-id="one-ch"'));
    for (const time of [0, inZoom(), projectDuration(CLOSE)]) expect(stage(CLOSE, time)).not.toContain('Loading the map…');
    requestOutlines(FINE);
    expect(vi.mocked(loadOutlines).mock.calls).toEqual([['western-europe', 'fine']]);
  });

  it('is not ready when only the coarse ones are there', async () => {
    requestOutlines(COARSE);
    await vi.waitFor(() => expect(stage(MAP, 0)).toContain('data-element-id="one"'));
    expect(stage(CLOSE, 0)).toContain('Loading the map…');
  });

  it('can fail on its own, and is there after another try', async () => {
    vi.mocked(loadOutlines).mockRejectedValueOnce(new Error('offline'));
    requestOutlines(FINE);
    requestOutlines(COARSE);
    await vi.waitFor(() => expect(stage(MAP, 0)).toContain('data-element-id="one"'));
    expect(stage(CLOSE, inZoom())).toContain('The map could not be loaded.');
    requestOutlines(FINE);
    await vi.waitFor(() => expect(stage(CLOSE, inZoom())).toContain('data-element-id="one-ch"'));
  });

  it('draws its own level beside a story that stays far away', async () => {
    const far = storyOf({ kind: 'map', map: 'western-europe', regions: ['CH'] });
    requestOutlines([...FINE, ...COARSE]);
    await vi.waitFor(() => expect([stage(CLOSE, 0), stage(far, 0)].some((html) => html.includes('Loading'))).toBe(false));
    const [fine, coarse] = [corners(stage(CLOSE, 0), 'one-ch'), corners(stage(far, 0), 'one-ch')];
    expect(fine).toBeGreaterThan(2 * coarse);
    expect(coarse).toBeGreaterThan(20);
  });
});

describe('a story without a map', () => {
  it('is drawn at once, and asks for nothing', () => {
    expect(stage(TEXT, 0)).toContain('data-element-id="one"');
    expect(waiting(TEXT)).toEqual(all(false));
    expect(loadOutlines).not.toHaveBeenCalled();
  });
});
