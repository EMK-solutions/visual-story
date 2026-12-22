// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHoldBefore, type HeldBy } from '../use-hold-before';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const POINTER: HeldBy = { kind: 'pointer' };
const KEY: HeldBy = { kind: 'key', code: 'KeyB' };

function start(canHold = true) {
  return renderHook(({ frameId, can }) => useHoldBefore(frameId, can), { initialProps: { frameId: 'p1', can: canHold } });
}

function held(by: HeldBy) {
  const hook = start();
  act(() => hook.result.current.start(by));
  expect(hook.result.current.isOn).toBe(true);
  return hook;
}

const hide = () => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  fireEvent(document, new Event('visibilitychange'));
};

describe('useHoldBefore', () => {
  it.each([
    ['pointerup', POINTER, () => fireEvent.pointerUp(window)],
    ['pointercancel', POINTER, () => fireEvent.pointerCancel(window)],
    ['the key up, whatever letter it gives', KEY, () => fireEvent.keyUp(window, { key: 'и', code: 'KeyB' })],
    ['the window losing the focus, by pointer', POINTER, () => fireEvent.blur(window)],
    ['the window losing the focus, by key', KEY, () => fireEvent.blur(window)],
    ['the page being hidden', KEY, hide],
  ])('ends on %s', (_name, by, end) => {
    const { result } = held(by);
    act(() => void end());
    expect(result.current.isOn).toBe(false);
  });

  it('is not ended by another key, nor a key hold by a pointer', () => {
    const { result } = held(KEY);
    act(() => void fireEvent.keyUp(window, { key: 'b', code: 'KeyA' }));
    act(() => void fireEvent.pointerUp(window));
    expect(result.current.isOn).toBe(true);
  });

  it('turns on and off by a press, which nothing else ends', () => {
    const { result } = start();
    act(() => result.current.toggle());
    act(() => void fireEvent.blur(window));
    act(() => void fireEvent.pointerUp(window));
    expect(result.current.isOn).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.isOn).toBe(false);
  });

  it('ends with another frame or once it can no longer hold, and does not come back', () => {
    for (const next of [{ frameId: 'p2', can: true }, { frameId: 'p1', can: false }]) {
      const { result, rerender } = held(KEY);
      rerender(next);
      expect(result.current.isOn).toBe(false);
      rerender({ frameId: 'p1', can: true });
      expect(result.current.isOn).toBe(false);
    }
  });

  it('does not start when it cannot hold', () => {
    const { result, rerender } = start(false);
    act(() => result.current.start(POINTER));
    act(() => result.current.toggle());
    rerender({ frameId: 'p1', can: true });
    expect(result.current.isOn).toBe(false);
  });
});
