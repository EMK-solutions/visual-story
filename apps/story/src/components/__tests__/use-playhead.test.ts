// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePlayhead } from '../use-playhead';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('usePlayhead', () => {
  it('never runs back when its first frame is older than its start', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const { result } = renderHook(() => usePlayhead(10, 3));
    act(() => result.current.setPlaying(true));
    const started = performance.now();
    act(() => frames.shift()?.(started - 12));
    expect(result.current.timeSeconds).toBe(3);
    act(() => frames.shift()?.(started + 500));
    expect(result.current.timeSeconds).toBeGreaterThan(3.4);
  });
});
