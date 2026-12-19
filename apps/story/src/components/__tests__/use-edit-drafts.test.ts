// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditDrafts } from '../use-edit-drafts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useEditDrafts', () => {
  it('shows the draft at once and applies it after 200 ms', () => {
    const apply = vi.fn();
    const { result } = renderHook(() => useEditDrafts(apply));
    act(() => result.current.change('a', 'x'));
    expect(result.current.drafts).toEqual({ a: 'x' });
    expect(apply).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(199));
    expect(apply).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith('a', 'x');
    expect(result.current.drafts).toEqual({});
  });

  it('restarts the pause at each keystroke and applies the last words', () => {
    const apply = vi.fn();
    const { result } = renderHook(() => useEditDrafts(apply));
    act(() => result.current.change('a', 'x'));
    act(() => vi.advanceTimersByTime(100));
    act(() => result.current.change('a', 'xy'));
    act(() => vi.advanceTimersByTime(199));
    expect(apply).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(apply.mock.calls).toEqual([['a', 'xy']]);
  });

  it('applies several keys in the order typed', () => {
    const apply = vi.fn();
    const { result } = renderHook(() => useEditDrafts(apply));
    act(() => result.current.change('b', '1'));
    act(() => result.current.change('a', '2'));
    act(() => vi.advanceTimersByTime(200));
    expect(apply.mock.calls).toEqual([['b', '1'], ['a', '2']]);
  });

  it('applies at once on commit, and not again later', () => {
    const apply = vi.fn();
    const { result } = renderHook(() => useEditDrafts(apply));
    act(() => result.current.change('a', 'x'));
    act(() => result.current.commit());
    expect(apply).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('applies what is pending when it unmounts', () => {
    const apply = vi.fn();
    const { result, unmount } = renderHook(() => useEditDrafts(apply));
    act(() => result.current.change('a', 'x'));
    unmount();
    expect(apply.mock.calls).toEqual([['a', 'x']]);
    vi.advanceTimersByTime(1000);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('calls the latest apply', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ apply }) => useEditDrafts(apply), { initialProps: { apply: first } });
    act(() => result.current.change('a', 'x'));
    rerender({ apply: second });
    act(() => vi.advanceTimersByTime(200));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('a', 'x');
  });
});
