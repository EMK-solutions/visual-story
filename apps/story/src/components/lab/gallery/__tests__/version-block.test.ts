// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import { VersionBlock } from '../VersionBlock';
import { COUNTS, jsonResponse, pattern } from './fixtures';

vi.mock('../KeyStills', () => ({ KeyStills: () => createElement('div', { 'data-testid': 'stills' }) }));
vi.mock('../../../StoryViewer', () => ({ StoryViewer: () => createElement('div', { 'data-testid': 'viewer' }) }));
vi.mock('@/lib/frame-origins', () => ({ frameOrigins: () => new Map() }));

const version = pattern('GAL-AAA-01', 'Counting', ['a']).versions[0]!;
const fetchMock = vi.fn();

function renderBlock(overrides: { onMarks?: () => void; onDeleted?: () => void; isPlaying?: boolean; onPlay?: () => void } = {}) {
  const props = { patternId: 'GAL-AAA-01', version, words: 'Counting.', differences: [], mark: undefined, isBest: false, onMarks: overrides.onMarks ?? vi.fn(), onDeleted: overrides.onDeleted ?? vi.fn(), isPlaying: overrides.isPlaying ?? false, onPlay: overrides.onPlay ?? vi.fn(), onClose: vi.fn() };
  return render(createElement(VersionBlock, props));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VersionBlock', () => {
  it('marks a version good with a note and shows Saved', async () => {
    const marks = { marks: [], best: {} };
    fetchMock.mockImplementation(async (url: string) => (String(url).startsWith('/api/gallery/version') ? jsonResponse({ project: {} as Project, counts: COUNTS }) : jsonResponse({ marks })));
    const onMarks = vi.fn();
    renderBlock({ onMarks });
    await screen.findByTestId('gallery-counts');
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'clear count' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    const post = fetchMock.mock.calls.find((call) => String(call[0]) === '/api/gallery/marks');
    expect(JSON.parse((post?.[1] as RequestInit).body as string)).toEqual({ patternId: 'GAL-AAA-01', versionId: 'a', verdict: 'good', note: 'clear count' });
    expect(onMarks).toHaveBeenCalledWith(marks);
  });

  it('shows the snapshots by default and the player instead when playing', async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ project: {} as Project, counts: COUNTS }));
    const onPlay = vi.fn();
    renderBlock({ onPlay });
    await screen.findByTestId('stills');
    expect(screen.getByRole('button', { name: 'Snapshots' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('viewer')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(onPlay).toHaveBeenCalled();
    cleanup();
    renderBlock({ isPlaying: true });
    await screen.findByTestId('viewer');
    expect(screen.queryByTestId('stills')).toBeNull();
  });

  it('deletes the version after a confirm, and not without one', async () => {
    const marks = { marks: [], best: {} };
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => (init?.method === 'DELETE' ? jsonResponse({ marks }) : jsonResponse({ project: {} as Project, counts: COUNTS })));
    const onDeleted = vi.fn();
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    renderBlock({ onDeleted });
    await screen.findByTestId('gallery-counts');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(fetchMock.mock.calls.some((call) => (call[1] as RequestInit | undefined)?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(marks));
    const call = fetchMock.mock.calls.find((each) => (each[1] as RequestInit | undefined)?.method === 'DELETE');
    expect(String(call?.[0])).toBe('/api/gallery/version?pattern=GAL-AAA-01&version=a');
  });

  it('shows the issues of a version that does not compile', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Does not compile', issues: ['step 2: unknown element'] }, 422));
    renderBlock();
    await waitFor(() => expect(screen.getByTestId('gallery-issues').textContent).toContain('step 2: unknown element'));
    expect(screen.queryByTestId('stills')).toBeNull();
  });

  it('shows the error of a failed save', async () => {
    fetchMock.mockImplementation(async (url: string) => (String(url).startsWith('/api/gallery/version') ? jsonResponse({ project: {} as Project, counts: { ...COUNTS, wordsMatch: false } }) : jsonResponse({ error: 'Disk full' }, 500)));
    renderBlock();
    await screen.findByText('words differ');
    fireEvent.click(screen.getByRole('button', { name: 'Bad' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Disk full');
  });
});
