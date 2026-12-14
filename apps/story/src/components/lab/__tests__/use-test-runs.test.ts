// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EMPTY_REVIEW } from '../review';
import type { OutlineAttempt } from '../test-runs';
import { useTestRuns } from '../use-test-runs';

const outline: OutlineAttempt = { at: '2026-12-14T10:00:00.000Z', ok: true, text: '# Lantern', issues: [] };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('saves with a run the script it drafted from', async () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === 'POST' ? {} : { runs: [] })));
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useTestRuns());
  await waitFor(() => expect(result.current.set).not.toBeNull());

  const narration = { name: 'lantern', seconds: [3.2, 2.4] };
  act(() => void result.current.start('The lantern hangs outside.', outline, { kind: 'spec', narration }));
  expect(result.current.active).toMatchObject({ kind: 'spec', narration });
  const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
  expect(JSON.parse(String(sent?.[1]?.body)).run).toMatchObject({ brief: 'The lantern hangs outside.', narration });

  act(() => void result.current.start('A brief about a lantern.', outline, { kind: 'spec' }));
  expect(result.current.active).not.toHaveProperty('narration');
});

it('archives a run without making it the active one, and throws when it can not be saved', async () => {
  let status = 200;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => (init?.method === 'POST' ? new Response('{}', { status }) : new Response(JSON.stringify({ runs: [] })))));
  const { result } = renderHook(() => useTestRuns());
  await waitFor(() => expect(result.current.set).not.toBeNull());
  const kept = { brief: 'The lantern hangs outside.', outline, scripts: [], review: EMPTY_REVIEW };
  await act(() => result.current.archive(kept));
  expect(result.current.runs).toMatchObject([kept]);
  expect(result.current.active).toBeNull();
  status = 500;
  await expect(result.current.archive(kept)).rejects.toThrow('Could not save the test run (500)');
  expect(result.current.runs).toHaveLength(1);
});

it('tells whether the last write of a run arrived', async () => {
  let status = 500;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => (init?.method === 'POST' ? new Response('{}', { status }) : new Response(JSON.stringify({ runs: [] })))));
  const { result } = renderHook(() => useTestRuns());
  await waitFor(() => expect(result.current.set).not.toBeNull());
  let id = '';
  act(() => void (id = result.current.start('A brief about a lantern.', outline)!.id));
  expect(await act(() => result.current.isWritten(id))).toBe(false);
  status = 200;
  act(() => result.current.update(id, (run) => ({ ...run, feedback: 'Good' }), { debounce: true }));
  expect(await act(() => result.current.isWritten(id))).toBe(true);
  expect(await act(() => result.current.isWritten('run-from-disk'))).toBe(true);
});
