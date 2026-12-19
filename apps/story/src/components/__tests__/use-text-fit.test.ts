// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TextDrift } from '@/lib/measure/drift';
import { useTextFit, type TextFitAt } from '../use-text-fit';

function drifts(elementId: string): TextDrift[] {
  return [
    { elementId, kind: 'title', text: elementId, box: { width: 1, height: 1 }, room: { width: 1, height: 1 }, lines: 1, wordsWidth: 1, wordsHeight: 1, overflowX: 0, overflowY: 0, slack: 0, fit: 'fits' },
  ];
}

/** A `read` whose answers the test gives, one by one. */
function fakeRead() {
  const pending: Array<{ resolve: (value: TextDrift[]) => void; reject: (reason: Error) => void }> = [];
  const read = vi.fn((_root: ParentNode, _signal: AbortSignal) => new Promise<TextDrift[]>((resolve, reject) => pending.push({ resolve, reject })));
  return { read, next: () => pending.shift() ?? expect.fail('no check pending') };
}

const AT: TextFitAt = { layout: 'stored', snapshotId: 'k1', font: 'inter' };

function setup(root: HTMLElement | null = document.createElement('div'), at: TextFitAt = AT) {
  const fake = fakeRead();
  const ref = { current: root };
  const hook = renderHook((props: TextFitAt) => useTextFit(ref, props, fake.read), { initialProps: at });
  return { ...fake, hook };
}

describe('useTextFit', () => {
  it('does not read without a stage or a key frame', () => {
    const { read, hook } = setup(null);
    act(() => hook.result.current.check());
    expect(read).not.toHaveBeenCalled();
    const second = setup(document.createElement('div'), { ...AT, snapshotId: null });
    act(() => second.hook.result.current.check());
    expect(second.read).not.toHaveBeenCalled();
  });

  it('checks, then keeps the result of the shown layout', async () => {
    const { hook, next } = setup();
    act(() => hook.result.current.check());
    expect(hook.result.current.isChecking).toBe(true);
    await act(async () => next().resolve(drifts('stored')));
    expect(hook.result.current.current).toEqual(drifts('stored'));
    expect(hook.result.current.isChecking).toBe(false);
  });

  it('lists the other layout of the same key frame beside the shown one', async () => {
    const { hook, next } = setup();
    act(() => hook.result.current.check());
    await act(async () => next().resolve(drifts('stored')));
    hook.rerender({ ...AT, layout: 'measured' });
    expect(hook.result.current.current).toBeNull();
    expect(hook.result.current.other).toEqual(drifts('stored'));
    act(() => hook.result.current.check());
    await act(async () => next().resolve(drifts('measured')));
    expect(hook.result.current.current).toEqual(drifts('measured'));
    expect(hook.result.current.other).toEqual(drifts('stored'));
  });

  it('shows the message of a failed check', async () => {
    const { hook, next } = setup();
    act(() => hook.result.current.check());
    await act(async () => next().reject(new Error('no layout')));
    expect(hook.result.current.error).toBe('no layout');
    expect(hook.result.current.isChecking).toBe(false);
  });

  it('drops a check whose key frame, layout or font changed before it was read', async () => {
    const { hook, next } = setup();
    act(() => hook.result.current.check());
    hook.rerender({ ...AT, snapshotId: 'k2' });
    await act(async () => next().resolve(drifts('first')));
    expect(hook.result.current.current).toBeNull();
    expect(hook.result.current.isChecking).toBe(false);
    hook.rerender(AT);
    expect(hook.result.current.current).toBeNull();
    act(() => hook.result.current.check());
    hook.rerender({ ...AT, font: 'lora' });
    await act(async () => next().reject(new Error('late')));
    expect(hook.result.current.error).toBeNull();
    hook.rerender(AT);
    expect(hook.result.current.current).toBeNull();
  });

  it('keeps a check whose key frame came back before it was read', async () => {
    const { hook, next } = setup();
    act(() => hook.result.current.check());
    hook.rerender({ ...AT, snapshotId: 'k2' });
    hook.rerender(AT);
    await act(async () => next().resolve(drifts('first')));
    expect(hook.result.current.current).toEqual(drifts('first'));
  });

  it('aborts its check when it is unmounted, and drops the late result', async () => {
    const { hook, next, read } = setup();
    act(() => hook.result.current.check());
    const signal = read.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);
    hook.unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => next().resolve(drifts('late')));
    expect(hook.result.current.current).toBeNull();
  });
});

describe('useTextFit: editions of the measured layout (TM P7.4)', () => {
  const MEASURED: TextFitAt = { layout: 'measured', snapshotId: 'k1', font: 'inter', edition: 1 };

  it('shows a result of the measured layout only at the edition it was checked at', async () => {
    const { hook, next } = setup(document.createElement('div'), MEASURED);
    act(() => hook.result.current.check());
    await act(async () => next().resolve(drifts('one')));
    expect(hook.result.current.current).toEqual(drifts('one'));
    hook.rerender({ ...MEASURED, edition: 2 });
    expect(hook.result.current.current).toBeNull();
    hook.rerender({ ...MEASURED, edition: 1 });
    expect(hook.result.current.current).toEqual(drifts('one'));
  });

  it('keeps the stored layout’s result across editions', async () => {
    const { hook, next } = setup(document.createElement('div'), { ...AT, edition: 1 });
    act(() => hook.result.current.check());
    await act(async () => next().resolve(drifts('stored')));
    hook.rerender({ ...AT, edition: 5 });
    expect(hook.result.current.current).toEqual(drifts('stored'));
  });
});
