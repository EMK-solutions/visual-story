// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SaveState } from '../autosave';
import { useStoryboard } from '../use-storyboard';
import { useWhenSaved } from '../use-when-saved';
import { DOC_ID, fakeApi, jsonResponse, storedDoc } from './fake-api';

/** A saver whose saves end when the test says so. */
function show() {
  const saver = { isUnsaved: true, ends: [] as (() => void)[] };
  const flush = vi.fn(() => new Promise<void>((resolve) => saver.ends.push(resolve)));
  const isSaved = () => !saver.isUnsaved;
  const hook = renderHook(({ save }: { save: SaveState }) => useWhenSaved({ save, flush, isSaved }), { initialProps: { save: { kind: 'waiting' } as SaveState } });
  const end = (isUnsaved: boolean) =>
    act(async () => {
      saver.isUnsaved = isUnsaved;
      saver.ends.splice(0).forEach((resolve) => resolve());
    });
  return { ...hook, saver, flush, end };
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

it('never acts when the storyboard is gone from the server', async () => {
  const path = `/api/storyboards/${DOC_ID}`;
  fakeApi({ [`GET ${path}`]: () => jsonResponse({ doc: storedDoc() }), [`PUT ${path}`]: () => jsonResponse({ error: 'No such storyboard.' }, 404) });
  const { result } = renderHook(() => {
    const state = useStoryboard(DOC_ID);
    return { state, whenSaved: useWhenSaved(state) };
  });
  await vi.waitFor(() => expect(result.current.state.doc).not.toBeNull(), { timeout: 5_000 });
  const done = vi.fn();
  act(() => {
    result.current.state.change((edit) => ({ ...edit, name: 'Renamed' }));
    result.current.whenSaved(done);
  });
  await vi.waitFor(() => expect(result.current.state.save).toEqual({ kind: 'gone' }), { timeout: 5_000 });
  await act(async () => undefined);
  expect(done).not.toHaveBeenCalled();
});
