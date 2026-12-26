// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateProgress, type CreateProgressProps } from '../CreateProgress';
import type { CreateOutcome } from '../create-outcome';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const outcome: CreateOutcome = {
  mode: 'key-frames',
  attempts: [{ number: 1, faults: 0, seconds: 10 }],
  scenes: [
    { number: 1, title: '', frames: 2 },
    { number: 2, title: 'On the road', frames: 1 },
  ],
  versionId: 'v1',
  approvalsLeft: 0,
  seconds: 10,
  costUsd: null,
  faultsLeft: { shown: [], count: 0 },
  problem: null,
  notApplied: 0,
  unapplied: [],
};

describe('CreateProgress', () => {
  it('names an untitled scene by its number alone', () => {
    render(createElement(CreateProgress, { state: { kind: 'done', mode: 'key-frames', outcome }, estimateSeconds: null }));
    expect(screen.getByText('✓ Scene 1 · 2 key frames')).toBeTruthy();
    expect(screen.getByText('✓ Scene 2 · On the road · 1 key frame')).toBeTruthy();
  });

  it.each([
    [0, null],
    [1, '1 approval was not copied, because this key frame looks a little different now. Please check it.'],
    [2, '2 approvals were not copied, because these key frames look a little different now. Please check them.'],
  ])('says that %i approvals were not copied', (approvalsLeft, words) => {
    render(createElement(CreateProgress, { state: { kind: 'done', mode: 'key-frames', outcome: { ...outcome, approvalsLeft } }, estimateSeconds: null }));
    expect(screen.queryByText(/approvals? w/)?.textContent ?? null).toBe(words);
  });

  it('sends to the Update tab for the notes a kept update did not apply', () => {
    const kept: CreateOutcome = { ...outcome, mode: 'update', notApplied: 2 };
    render(createElement(CreateProgress, { state: { kind: 'done', mode: 'update', outcome: kept }, estimateSeconds: null }));
    expect(screen.getByText('2 notes not applied: see the Update tab.')).toBeTruthy();
  });
});

const T0 = Date.parse('2026-12-01T12:00:00.000Z');
const FIRST = { number: 1, most: 3, faults: 3, endedAt: T0 + 41_000 };
const asking = (answers: (typeof FIRST)[]): CreateProgressProps['state'] => ({ kind: 'asking', mode: 'key-frames', startedAt: T0, answers });
const progress = (state: CreateProgressProps['state']) => createElement(CreateProgress, { state, estimateSeconds: 29 });
const box = () => screen.getByRole('group', { name: 'Progress' });

describe('CreateProgress: a run under way', () => {
  it('shows the first answer with its estimate, and no total', () => {
    vi.spyOn(Date, 'now').mockReturnValue(T0 + 12_000);
    render(progress(asking([])));
    expect(box().textContent).toBe('Writing the storyboard0:12 (about 0:30)');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('shows the finished step, the current one and the total', () => {
    vi.spyOn(Date, 'now').mockReturnValue(T0 + 53_000);
    render(progress(asking([FIRST])));
    expect(within(screen.getByRole('list', { name: 'Finished steps' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['✓Storyboard written0:41']);
    expect(box().textContent).toBe('✓Storyboard written0:41Fixing 3 problems · pass 1 of 20:12 (about 0:30)Total0:53');
  });

  it('gives no estimate while the version is saved', () => {
    vi.spyOn(Date, 'now').mockReturnValue(T0 + 41_000);
    render(progress(asking([{ ...FIRST, faults: 0 }])));
    expect(box().textContent).toBe('✓Storyboard written0:41Finishing0:00Total0:41');
  });

  it('keeps one live region from saving on, with only the words in it', () => {
    vi.spyOn(Date, 'now').mockReturnValue(T0 + 53_000);
    const { rerender } = render(progress({ kind: 'saving', mode: 'key-frames' }));
    const live = screen.getByRole('status');
    expect(box().textContent).toBe('Saving your changes…');
    rerender(progress(asking([])));
    expect(screen.getByRole('status')).toBe(live);
    expect(live.textContent).toBe('Writing the storyboard');
    rerender(progress(asking([FIRST])));
    expect(screen.getByRole('status')).toBe(live);
    expect(live.textContent).toBe('Fixing 3 problems · pass 1 of 2');
  });
});
