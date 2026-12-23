// @vitest-environment jsdom
import { DEMO_FRAME } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FrameMarksFile, KeyFrameList } from '@/lib/key-frame-types';
import { KeyFramesPage } from '../KeyFramesPage';
import { clearSourceProjectCache } from '../use-source-project';
import { frame, jsonResponse, mark } from './fixtures';

vi.mock('../../Stage', () => ({ Stage: () => createElement('div', { 'data-testid': 'stage' }) }));

const LIST: KeyFrameList = {
  sources: [{ key: 'demo:a', kind: 'demo', label: 'Story A', section: 'patterns', group: 'Counting', origin: 'demo', best: true }],
  frames: [frame('s1', { arrangement: 'row' }), frame('s2', { arrangement: 'row' }), frame('s3', { arrangement: 'grid' })],
  problems: ['v2:broken: no script'],
  bestProblem: false,
};

let marks: FrameMarksFile;
let posts: unknown[];

beforeEach(() => {
  marks = { marks: [] };
  posts = [];
  clearSourceProjectCache();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/key-frames/marks')) {
        if (init?.method === 'POST') {
          const change = JSON.parse(String(init.body)) as { snapshotId: string; verdict: 'best' | 'good' | 'fix' | 'bad' | null; hash: string; sourceKey: string };
          posts.push(change);
          marks = { marks: [...marks.marks.filter((m) => m.snapshotId !== change.snapshotId), ...(change.verdict ? [{ ...mark(change.snapshotId, change.verdict, change.hash) }] : [])] };
        }
        return jsonResponse({ marks });
      }
      if (url.startsWith('/api/key-frames/project')) return jsonResponse({ project: { frame: DEMO_FRAME } });
      return jsonResponse(LIST);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const serve = (list: KeyFrameList) => {
  const before = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (url.startsWith('/api/key-frames') && !url.startsWith('/api/key-frames/marks') && !url.startsWith('/api/key-frames/project') ? jsonResponse(list) : before(url, init))));
};

const cards = () => screen.getAllByTestId('frame-card');

describe('KeyFramesPage', () => {
  it('shows sections, the count and the problems', async () => {
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    expect(screen.getByRole('heading', { name: 'grid (1)' })).toBeTruthy();
    expect(screen.getByTestId('frame-count').textContent).toBe('3 of 3 frames');
    expect(screen.getByTestId('frame-problems').textContent).toContain('no script');
  });

  it('shows the mark bar under the selected card only', async () => {
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    expect(screen.queryByTestId('mark-bar')).toBeNull();
    fireEvent.click(cards()[1]!);
    expect(screen.getAllByTestId('mark-bar')).toHaveLength(1);
    expect(cards()[1]!.contains(screen.getByTestId('mark-bar'))).toBe(true);
  });

  it('marks with key 2 and moves to the next frame', async () => {
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    fireEvent.click(cards()[0]!);
    fireEvent.keyDown(window, { key: '2' });
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ snapshotId: 's1', verdict: 'good', hash: 'h-s1' });
    expect(cards()[1]!.getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(screen.getByTestId('mark-dot').getAttribute('data-state')).toBe('good'));
  });

  it('hides marked frames with Unmarked only', async () => {
    marks = { marks: [mark('s1', 'good')] };
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    fireEvent.click(screen.getByLabelText('Unmarked only'));
    expect(screen.getByTestId('frame-count').textContent).toBe('2 of 3 frames');
    expect(cards().map((card) => card.dataset.frameId)).not.toContain('demo:a#s1#h-s1');
  });

  it('puts the mark back and shows a message when saving fails', async () => {
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'disk full' }, 500)));
    fireEvent.click(cards()[0]!);
    fireEvent.keyDown(window, { key: '1' });
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('disk full');
    expect(screen.queryByTestId('mark-dot')).toBeNull();
  });

  it('shows only the frames of best stories by default, and all with the switch off', async () => {
    serve({
      sources: [...LIST.sources, { key: 'demo:b', kind: 'demo', label: 'Story B', section: 'patterns', group: 'Counting', origin: 'demo', best: false }],
      frames: [...LIST.frames, { ...frame('t1', { arrangement: 'row' }), sourceKey: 'demo:b', id: 'demo:b#t1#h-t1' }],
      problems: [],
      bestProblem: false,
    });
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    expect(screen.getByTestId('frame-count').textContent).toBe('3 of 3 frames');
    fireEvent.click(screen.getByLabelText('Best stories only'));
    await screen.findByRole('heading', { name: 'row (3)' });
    expect(screen.getByTestId('frame-count').textContent).toBe('4 of 4 frames');
  });

  it('says so, with a link to the gallery, when no story is best', async () => {
    serve({ ...LIST, sources: LIST.sources.map((source) => ({ ...source, best: false })) });
    render(createElement(KeyFramesPage));
    const message = await screen.findByTestId('no-best');
    expect(message.textContent).toContain('No story is marked best yet');
    expect(message.querySelector('a')?.getAttribute('href')).toBe('/lab/gallery');
    expect(screen.getByTestId('frame-count').textContent).toBe('0 of 0 frames');
  });

  it('leaves the best switch on when Clear is pressed', async () => {
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    fireEvent.click(screen.getByLabelText('Unmarked only'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect((screen.getByLabelText('Unmarked only') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText('Best stories only') as HTMLInputElement).checked).toBe(true);
  });

  it('keeps the best switch off when Clear is pressed', async () => {
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (2)' });
    fireEvent.click(screen.getByLabelText('Best stories only'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect((screen.getByLabelText('Best stories only') as HTMLInputElement).checked).toBe(false);
  });

  it('says the best stories could not be found, not that none is marked', async () => {
    serve({ ...LIST, sources: LIST.sources.map((source) => ({ ...source, best: false })), bestProblem: true });
    render(createElement(KeyFramesPage));
    const message = await screen.findByTestId('best-unreadable');
    expect(message.textContent).toContain('The best stories could not be found (see the problems above). Turn off Best stories only to see every frame.');
    expect(screen.queryByTestId('no-best')).toBeNull();
  });

  it('filters and groups by section', async () => {
    serve({
      sources: [LIST.sources[0]!, { key: 'demo:b', kind: 'demo', label: 'Story B', section: 'static-presets', group: 'Static-slide presets / Agenda', origin: 'demo', best: true }],
      frames: [...LIST.frames, { ...frame('s4', { arrangement: 'row' }), sourceKey: 'demo:b', id: 'demo:b#s4#h-s4' }],
      problems: [],
      bestProblem: false,
    });
    render(createElement(KeyFramesPage));
    await screen.findByRole('heading', { name: 'row (3)' });
    const facet = screen.getByTestId('facet-section');
    expect([...facet.querySelectorAll('button')].map((button) => button.textContent)).toEqual(['Patterns (3)', 'Static-slide presets (1)']);
    fireEvent.click(screen.getByRole('button', { name: 'Static-slide presets (1)' }));
    expect(screen.getByTestId('frame-count').textContent).toBe('1 of 4 frames');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.change(screen.getByLabelText('Group by'), { target: { value: 'section' } });
    const headings = await screen.findAllByRole('heading', { name: /\(\d+\)$/ });
    expect(headings.map((heading) => heading.textContent)).toEqual(['Patterns (3)', 'Static-slide presets (1)']);
  });
});
