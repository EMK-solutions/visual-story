// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useUpdateTabs } from '../use-update-tabs';

afterEach(cleanup);

describe('useUpdateTabs', () => {
  it('opens and closes a tab per version, with a new number for each ask', () => {
    const { result } = renderHook(useUpdateTabs);
    expect(result.current.asksOf('v2')).toBe(0);
    act(() => result.current.open('v2'));
    const first = result.current.asksOf('v2');
    expect(first).toBeGreaterThan(0);
    act(() => result.current.open('v3'));
    expect(result.current.asksOf('v2')).toBe(first);
    act(() => result.current.close('v2'));
    expect(result.current.asksOf('v2')).toBe(0);
    expect(result.current.asksOf('v3')).toBeGreaterThan(0);
    act(() => result.current.open('v2'));
    expect(result.current.asksOf('v2')).toBeGreaterThan(result.current.asksOf('v3'));
  });

  it('keeps open and close, and the object until a tab changes', () => {
    const { result, rerender } = renderHook(useUpdateTabs);
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
    act(() => result.current.open('v2'));
    expect(result.current).not.toBe(before);
    expect(result.current.open).toBe(before.open);
    expect(result.current.close).toBe(before.close);
  });
});
