// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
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
