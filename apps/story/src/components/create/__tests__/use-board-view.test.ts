// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlace, ReviewTab } from '../review-view';
import { useBoardView } from '../use-board-view';

afterEach(cleanup);

const place = (tab: ReviewTab, asks: number): ReviewPlace => ({ frameId: 'p1', tab, asks });

function start(at: ReviewPlace | undefined, asks = 0) {
  const pick = vi.fn();
  const hook = renderHook((now: number) => useBoardView({ pick, frameId: 'p1' }, at, now), { initialProps: asks });
  return { pick, ...hook };
}

describe('useBoardView: the first tab', () => {
  it.each([
    ['nothing kept', undefined, 0, 'notes'],
    ['the tab left', place('script', 0), 0, 'script'],
    ['a new ask', place('script', 0), 3, 'update'],
    ['a new ask and nothing kept', undefined, 1, 'update'],
    ['the same ask, on the tab left', place('motion', 3), 3, 'motion'],
    ['left on a tab that is closed now', place('update', 3), 0, 'notes'],
    ['left on the tab that is still open', place('update', 3), 3, 'update'],
  ] as const)('is right for %s', (_name, at, asks, tab) => {
    expect(start(at, asks).result.current.tab).toBe(tab);
  });
});

describe('useBoardView: later', () => {
  it('opens the tab from All when it is asked for, on one frame', () => {
    const { result, rerender } = start(undefined);
    act(() => result.current.chooseLayout('all'));
    rerender(1);
    expect([result.current.tab, result.current.layout]).toEqual(['update', 'one']);
  });

  it('goes to Notes when the open tab closes, and keeps another tab', () => {
    const { result, rerender } = start(undefined, 1);
    rerender(0);
    expect(result.current.tab).toBe('notes');
    rerender(2);
    act(() => result.current.setTab('script'));
    rerender(0);
    expect(result.current.tab).toBe('script');
  });

  it('picks the frame it opens, and rests the player for All', () => {
    const { result, pick } = start(undefined);
    act(() => result.current.openFrame('p3'));
    act(() => result.current.chooseLayout('all'));
    expect(pick.mock.calls).toEqual([['p3'], ['p1']]);
  });
});
