// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { Project } from '@visual-flow/story-core';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import { useEditTiming } from '../use-edit-timing';

const READY: MeasuredLayout = { status: 'ready', font: 'inter', measurer: estimateMeasurer, project: {} as Project, faults: [], boxes: { texts: 1, changed: 0, ids: [] }, ms: 12 };

function setup() {
  const queue: Array<() => void> = [];
  const cancel = vi.fn();
  const frame = vi.fn((callback: () => void) => {
    queue.push(callback);
    return cancel;
  });
  const hook = renderHook(
    (props: { revision: number; appliedAt: number | null; measured: MeasuredLayout; isRefreshing: boolean }) =>
      useEditTiming(props.revision, props.appliedAt, props.measured, props.isRefreshing, { frame, now: () => 150 }),
    { initialProps: { revision: 0, appliedAt: null as number | null, measured: READY, isRefreshing: false } },
  );
  return { hook, frame, cancel, runFrame: () => act(() => queue.splice(0).forEach((callback) => callback())) };
}

describe('useEditTiming', () => {
  it('has no times before the author changed anything', () => {
    const { hook, frame } = setup();
    expect(hook.result.current).toEqual({ assemblyMs: null, screenMs: null });
    expect(frame).not.toHaveBeenCalled();
  });

  it('gives the assembly time at once and the screen time once the frame is painted', () => {
    const { hook, runFrame } = setup();
    hook.rerender({ revision: 2, appliedAt: 100, measured: READY, isRefreshing: false });
    expect(hook.result.current).toEqual({ assemblyMs: 12, screenMs: null });
    runFrame();
    expect(hook.result.current).toEqual({ assemblyMs: 12, screenMs: 50 });
  });

  it('gives nothing while new letters load', () => {
    const { hook, frame } = setup();
    hook.rerender({ revision: 2, appliedAt: 100, measured: READY, isRefreshing: true });
    expect(hook.result.current.assemblyMs).toBeNull();
    expect(frame).not.toHaveBeenCalled();
  });

  it('forgets the screen time of an earlier change', () => {
    const { hook, runFrame } = setup();
    hook.rerender({ revision: 2, appliedAt: 100, measured: READY, isRefreshing: false });
    runFrame();
    hook.rerender({ revision: 3, appliedAt: 120, measured: { ...READY, ms: 20 }, isRefreshing: false });
    expect(hook.result.current).toEqual({ assemblyMs: 20, screenMs: null });
    runFrame();
    expect(hook.result.current.screenMs).toBe(30);
  });

  it('cancels its frame when unmounted before it is painted', () => {
    const { hook, cancel } = setup();
    hook.rerender({ revision: 2, appliedAt: 100, measured: READY, isRefreshing: false });
    hook.unmount();
    expect(cancel).toHaveBeenCalled();
  });
});
