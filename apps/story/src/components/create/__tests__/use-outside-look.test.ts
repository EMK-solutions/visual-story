// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOK_EVERY_MS, useOutsideLook } from '../use-outside-look';

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const focus = () => act(async () => void window.dispatchEvent(new Event('focus')));
const turn = (state: DocumentVisibilityState) =>
  act(async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useOutsideLook', () => {
  it('looks on focus and every 15 seconds, not at once', async () => {
    const look = vi.fn(async () => undefined);
    renderHook(() => useOutsideLook(look));
    expect(look).not.toHaveBeenCalled();
    await focus();
    expect(look).toHaveBeenCalledTimes(1);
    await wait(LOOK_EVERY_MS * 2);
    expect(look).toHaveBeenCalledTimes(3);
  });

  it('does not look while hidden, and looks when it is seen again', async () => {
    const look = vi.fn(async () => undefined);
    renderHook(() => useOutsideLook(look));
    await turn('hidden');
    await wait(LOOK_EVERY_MS * 3);
    expect(look).not.toHaveBeenCalled();
    await turn('visible');
    expect(look).toHaveBeenCalledTimes(1);
  });

  it('looks one at a time, and goes on after one that failed', async () => {
    let fail: () => void = () => undefined;
    const look = vi.fn(() => new Promise<void>((_resolve, reject) => (fail = () => reject(new Error('offline')))));
    renderHook(() => useOutsideLook(look));
    await focus();
    await focus();
    await wait(LOOK_EVERY_MS);
    expect(look).toHaveBeenCalledTimes(1);
    fail();
    await wait(LOOK_EVERY_MS);
    expect(look).toHaveBeenCalledTimes(2);
  });

  it('stops on unmount', async () => {
    const look = vi.fn(async () => undefined);
    renderHook(() => useOutsideLook(look)).unmount();
    await focus();
    await turn('visible');
    await wait(LOOK_EVERY_MS);
    expect(look).not.toHaveBeenCalled();
  });
});
