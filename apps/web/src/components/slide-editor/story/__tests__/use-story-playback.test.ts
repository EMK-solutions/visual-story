import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMapOutlines, type OutlinesStatus } from '../../../../../../story/src/components/use-map-outlines';
import { useStoryPlayback } from '../use-story-playback';

vi.mock('../../../../../../story/src/components/use-map-outlines', () => ({ useMapOutlines: vi.fn() }));

const outlines = (status: OutlinesStatus) => vi.mocked(useMapOutlines).mockReturnValue({ status, retry: () => {} });

describe('useStoryPlayback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts its clock when the outlines of the maps are loaded, from the beginning', () => {
    outlines('loading');
    const { result, rerender } = renderHook(() => useStoryPlayback('chapters'));
    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current.playing).toBe(true);
    expect(result.current.timeSeconds).toBe(0);

    outlines('ready');
    rerender();
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current.timeSeconds).toBeGreaterThan(0.3);
    expect(result.current.timeSeconds).toBeLessThanOrEqual(0.5);
  });

  it('plays a story at once when it waits for nothing', () => {
    outlines('ready');
    const { result } = renderHook(() => useStoryPlayback('chapters'));
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current.timeSeconds).toBeGreaterThan(0.3);
  });
});
