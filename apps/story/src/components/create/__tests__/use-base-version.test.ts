// @vitest-environment jsdom
import { cleanup, renderHook, waitFor, act } from '@testing-library/react';
import type { Project } from '@visual-flow/story-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoadedBoard } from '../loaded-board';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { useBaseVersion } from '../use-base-version';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { PARCEL_V1, UPDATE_ANSWER, UPDATE_PROJECT, updateVersion } from './parcel-versions';
import { BASE_URL, baseRoute } from './update-page-host';

const PROJECT = UPDATE_PROJECT as Project;
const SHEET = sheetOfVersion(PROJECT, UPDATE_ANSWER);
const BOARD: LoadedBoard = { version: updateVersion(), kind: 'storyboard', project: PROJECT, answer: UPDATE_ANSWER, sheet: SHEET, view: storyboardView(PROJECT, SHEET) };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const start = (shown: LoadedBoard | null) => renderHook((now: LoadedBoard | null) => useBaseVersion(DOC_ID, now), { initialProps: shown });

describe('useBaseVersion', () => {
  it('is null, and asks for nothing, for no version and for a storyboard', () => {
    const { calls } = fakeApi({});
    expect(start(null).result.current).toBeNull();
    expect(start({ ...BOARD, version: PARCEL_V1 }).result.current).toBeNull();
    expect(calls).toEqual([]);
  });

  it('loads the version the update was made from and compares the two', async () => {
    fakeApi({ [BASE_URL]: baseRoute });
    const { result, rerender } = start(BOARD);
    expect(result.current).toEqual({ status: 'loading', versionId: 'v1' });
    await waitFor(() => expect(result.current?.status).toBe('ready'), { timeout: 5_000 });
    const ready = result.current;
    expect(ready?.status === 'ready' && ready.comparison.rows.filter((row) => row.change === 'changed').map((row) => row.frameId)).toEqual(['p3']);
    rerender(BOARD);
    expect(result.current).toBe(ready);
  });

  it('says why it failed, and reads again on retry', async () => {
    let isDown = true;
    fakeApi({ [BASE_URL]: (init, url) => (isDown ? jsonResponse({ error: 'Not there.' }, 500) : baseRoute(init, url)) });
    const { result } = start(BOARD);
    await waitFor(() => expect(result.current?.status).toBe('failed'));
    const failed = result.current;
    expect(failed?.status === 'failed' && failed.message).toBe('Not there.');
    isDown = false;
    act(() => {
      if (failed?.status === 'failed') failed.retry();
    });
    await waitFor(() => expect(result.current?.status).toBe('ready'), { timeout: 5_000 });
  });

  it('takes a version without pictures as failed', async () => {
    fakeApi({ [BASE_URL]: () => jsonResponse({ version: PARCEL_V1, answer: null, project: null }) });
    const { result } = start(BOARD);
    await waitFor(() => expect(result.current?.status).toBe('failed'));
    expect(result.current?.status === 'failed' && result.current.message).toBe('Version v1 has no pictures.');
  });

  it('drops the late answer of a version no longer shown', async () => {
    let answer: () => void = () => undefined;
    fakeApi({ [BASE_URL]: (init, url) => new Promise<Response>((resolve) => (answer = () => resolve(baseRoute(init, url) as Response))) });
    const { result, rerender } = start(BOARD);
    rerender({ ...BOARD, version: PARCEL_V1 });
    await act(async () => answer());
    expect(result.current).toBeNull();
  });
});
