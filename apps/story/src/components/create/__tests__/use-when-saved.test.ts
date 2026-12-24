// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SaveState } from '../autosave';
import { useWhenSaved } from '../use-when-saved';

/** A saver whose saves end when the test says so. */
function show() {
  const saver = { isUnsaved: true, ends: [] as (() => void)[] };
  const flush = vi.fn(() => new Promise<void>((resolve) => saver.ends.push(resolve)));
  const hasUnsaved = () => saver.isUnsaved;
  const hook = renderHook(({ save }: { save: SaveState }) => useWhenSaved({ save, flush, hasUnsaved }), { initialProps: { save: { kind: 'waiting' } as SaveState } });
  const end = (isUnsaved: boolean) =>
    act(async () => {
      saver.isUnsaved = isUnsaved;
      saver.ends.splice(0).forEach((resolve) => resolve());
    });
  return { ...hook, saver, flush, end };
}
afterEach(cleanup);

it('saves at once, and acts once when that is done', async () => {
  const { result, flush, end, rerender } = show();
  const done = vi.fn();
  act(() => result.current(done));
  expect(flush).toHaveBeenCalledOnce();
  expect(done).not.toHaveBeenCalled();
  await end(false);
  rerender({ save: { kind: 'saved' } });
  expect(done).toHaveBeenCalledOnce();
});

it('waits after a failure for the next save', async () => {
  const { result, saver, end, rerender } = show();
  const done = vi.fn();
  act(() => result.current(done));
  await end(true);
  rerender({ save: { kind: 'failed', message: 'No room.' } });
  expect(done).not.toHaveBeenCalled();
  saver.isUnsaved = false;
  rerender({ save: { kind: 'saved' } });
  expect(done).toHaveBeenCalledOnce();
});

it('never acts without the page', async () => {
  const { result, end, unmount } = show();
  const done = vi.fn();
  act(() => result.current(done));
  unmount();
  await end(false);
  expect(done).not.toHaveBeenCalled();
});
