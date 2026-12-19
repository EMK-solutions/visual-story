// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { Project } from '@visual-flow/story-core';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import { EditTimingLine } from '../EditTimingLine';
import { useEditTiming, type EditTimingAt } from '../use-edit-timing';

/** A new ready layout (each assembly is a new object) that took `ms`. */
const ready = (ms: number): MeasuredLayout => ({ status: 'ready', font: 'inter', measurer: estimateMeasurer, project: {} as Project, faults: [], boxes: { texts: 1, changed: 0, ids: [] }, ms });
const FIRST = ready(30);
const BASE: EditTimingAt = { revision: 0, appliedAt: null, measured: FIRST, isRefreshing: false, isMeasuredShown: true };

function fakeFrame() {
  const queue: Array<() => void> = [];
  const cancel = vi.fn();
  const frame = vi.fn((callback: () => void) => {
    queue.push(callback);
    return cancel;
  });
  return { frame, cancel, runFrame: () => act(() => queue.splice(0).forEach((callback) => callback())) };
}

function setup() {
  const { frame, cancel, runFrame } = fakeFrame();
  const hook = renderHook((at: EditTimingAt) => useEditTiming(at, { frame, now: () => 150 }), { initialProps: BASE });
  const change = (extra: Partial<EditTimingAt>) => hook.rerender({ ...BASE, ...extra });
  return { hook, change, frame, cancel, runFrame };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useEditTiming', () => {
  it('has no times before the author changed anything', () => {
    const { hook, frame } = setup();
    expect(hook.result.current).toEqual({ assemblyMs: null, screenMs: null });
    expect(frame).not.toHaveBeenCalled();
  });

  it('gives the assembly time at once and the screen time once the frame is painted', () => {
    const { hook, change, runFrame } = setup();
    change({ revision: 2, appliedAt: 100, measured: ready(12) });
    expect(hook.result.current).toEqual({ assemblyMs: 12, screenMs: null });
    runFrame();
    expect(hook.result.current).toEqual({ assemblyMs: 12, screenMs: 50 });
  });

  it('gives nothing while new letters load, then the layout made with them', () => {
    const { hook, change, frame } = setup();
    change({ revision: 2, appliedAt: 100, measured: FIRST, isRefreshing: true });
    expect(hook.result.current.assemblyMs).toBeNull();
    expect(frame).not.toHaveBeenCalled();
    change({ revision: 2, appliedAt: 100, measured: ready(9) });
    expect(hook.result.current.assemblyMs).toBe(9);
  });

  it('gives nothing while the stored layout is drawn', () => {
    const { hook, change, frame } = setup();
    change({ revision: 2, appliedAt: 100, measured: ready(12), isMeasuredShown: false });
    expect(hook.result.current.assemblyMs).toBeNull();
    expect(frame).not.toHaveBeenCalled();
  });

  it('gives nothing for a change that leaves the drawn layout as it was', () => {
    const { hook, change, frame } = setup();
    change({ revision: 2, appliedAt: 100, measured: FIRST });
    expect(hook.result.current.assemblyMs).toBeNull();
    expect(frame).not.toHaveBeenCalled();
  });

  it('forgets the screen time of an earlier change', () => {
    const { hook, change, runFrame } = setup();
    change({ revision: 2, appliedAt: 100, measured: ready(12) });
    runFrame();
    change({ revision: 3, appliedAt: 120, measured: ready(20) });
    expect(hook.result.current).toEqual({ assemblyMs: 20, screenMs: null });
    runFrame();
    expect(hook.result.current.screenMs).toBe(30);
  });

  it('cancels its frame when unmounted before it is painted', () => {
    const { hook, change, cancel } = setup();
    change({ revision: 2, appliedAt: 100, measured: ready(12) });
    hook.unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it('records the screen time after the paint: a frame, then a task', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const hook = renderHook((at: EditTimingAt) => useEditTiming(at, { now: () => 150 }), { initialProps: BASE });
    hook.rerender({ ...BASE, revision: 1, appliedAt: 100, measured: ready(12) });
    expect(frames).toHaveLength(1);
    act(() => frames.splice(0).forEach((callback) => callback(0)));
    expect(hook.result.current.screenMs).toBeNull();
    act(() => vi.advanceTimersByTime(0));
    expect(hook.result.current.screenMs).toBe(50);
    vi.unstubAllGlobals();
  });
});

describe('EditTimingLine', () => {
  const line = (at: Partial<EditTimingAt>) => {
    const { frame, runFrame } = fakeFrame();
    const options = { frame, now: () => 140.6 };
    const view = render(createElement(EditTimingLine, { ...BASE, options }));
    view.rerender(createElement(EditTimingLine, { ...BASE, ...at, options }));
    return { runFrame };
  };
  const timing = () => screen.getByTestId('edit-timing');

  it('shows the times of the last edit', () => {
    const { runFrame } = line({ revision: 1, appliedAt: 100, measured: ready(12.34) });
    expect(timing().textContent).toBe('Last edit: laid out in 12.3 ms, on screen after —');
    runFrame();
    expect(timing().textContent).toBe('Last edit: laid out in 12.3 ms, on screen after 41 ms');
    expect(timing().className).not.toContain('text-red-700');
  });

  it('is red over the target', () => {
    line({ revision: 1, appliedAt: 100, measured: ready(60) });
    expect(timing().textContent).toBe('Last edit: laid out in 60.0 ms, on screen after —');
    expect(timing().className).toContain('text-red-700');
  });

  it('shows nothing before an edit', () => {
    line({});
    expect(screen.queryByTestId('edit-timing')).toBeNull();
  });
});
