// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUN_LOST } from '../read-run';
import { NOT_SAVED, useCreateRun } from '../use-create-run';
import { DOC_ID, fakeApi, openRun, storedDoc } from './fake-api';

const T0 = Date.parse('2026-12-01T12:00:00.000Z');
const answer = (number: number, faults: number) => ({ type: 'answer', number, most: 3, faults }) as const;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** An update that has started at T0, its lines sent by the test. */
async function startUpdate() {
  const run = openRun();
  const now = vi.spyOn(Date, 'now').mockReturnValue(T0);
  fakeApi({ 'POST /api/storyboard-agent': () => run.response });
  const onKept = vi.fn();
  const hook = renderHook(() => useCreateRun({ storyboardId: DOC_ID, editionId: 'e1', flush: async () => undefined, hasUnsaved: () => false, onKept }));
  let finished: Promise<void> = Promise.resolve();
  await act(async () => {
    finished = hook.result.current.update('v1');
  });
  return { run, now, onKept, hook, state: () => hook.result.current.state, finish: () => act(() => finished) };
}

const result = () => {
  const doc = storedDoc();
  return {
    type: 'result',
    result: { ok: true, done: true, mode: 'update', basedOn: 'v1', notApplied: [], attempts: [], project: null, projectAttempt: 1, model: 'm', costUsd: null, seconds: 50, saved: { doc, version: doc.versions[0] } },
  } as const;
};

describe('useCreateRun: a run in lines', () => {
  it('collects each answer with the time it came, then keeps the version', async () => {
    const { run, now, onKept, state, finish } = await startUpdate();
    expect(state()).toEqual({ kind: 'asking', mode: 'update', startedAt: T0, answers: [] });
    now.mockReturnValue(T0 + 41_000);
    act(() => run.send(answer(1, 3)));
    const first = { number: 1, most: 3, faults: 3, endedAt: T0 + 41_000 };
    await waitFor(() => expect(state()).toMatchObject({ answers: [first] }));
    now.mockReturnValue(T0 + 53_000);
    act(() => run.send(answer(2, 0)));
    await waitFor(() => expect(state()).toEqual({ kind: 'asking', mode: 'update', startedAt: T0, answers: [first, { number: 2, most: 3, faults: 0, endedAt: T0 + 53_000 }] }));
    run.send(result());
    await finish();
    expect(state().kind).toBe('done');
    expect(onKept).toHaveBeenCalledWith(storedDoc(), 'v1');
  });

  it('keeps no version in the page after the unmount', async () => {
    const { run, onKept, hook, finish } = await startUpdate();
    hook.unmount();
    run.send(answer(1, 0));
    run.send(result());
    await finish();
    expect(onKept).not.toHaveBeenCalled();
  });

  it('fails when the connection breaks, with no version kept', async () => {
    const { run, onKept, hook, state, finish } = await startUpdate();
    act(() => run.send(answer(1, 2)));
    await waitFor(() => expect(state()).toMatchObject({ answers: [{ number: 1 }] }));
    run.lose();
    await finish();
    expect(state()).toEqual({ kind: 'failed', mode: 'update', message: RUN_LOST, outcome: null });
    expect(hook.result.current.kept).toBe(0);
    expect(onKept).not.toHaveBeenCalled();
  });
});

describe('useCreateRun: chosen scenes', () => {
  const ASK = { mode: 'key-frames' as const, sceneIds: ['scene-a', 'scene-b'], basedOn: 'v3' };

  /** A page whose changes are being saved until the test says so. */
  function page(isUnsaved = false) {
    const run = openRun();
    const api = fakeApi({ 'POST /api/storyboard-agent': () => run.response });
    let saved: () => void = () => undefined;
    const flush = vi.fn(() => new Promise<void>((resolve) => (saved = resolve)));
    const hook = renderHook(() => useCreateRun({ storyboardId: DOC_ID, editionId: 'e1', flush, hasUnsaved: () => isUnsaved, onKept: vi.fn() }));
    return { run, api, flush, hook, state: () => hook.result.current.state, save: () => act(async () => saved()) };
  }

  it('saves first, then asks, and knows the number of scenes all the way', async () => {
    const { api, hook, state, save } = page();
    act(() => void hook.result.current.startScenes(ASK, 29));
    expect(state()).toEqual({ kind: 'saving', mode: 'key-frames', scenes: 2, estimateSeconds: 29 });
    expect(api.calls).toHaveLength(0);
    await save();
    await waitFor(() => expect(state()).toMatchObject({ kind: 'asking', mode: 'key-frames', scenes: 2, estimateSeconds: 29, answers: [] }));
    expect(api.calls.map((call) => call.body)).toEqual([{ storyboardId: DOC_ID, editionId: 'e1', ...ASK, stream: true }]);
  });

  it('asks nothing when the last changes are not saved', async () => {
    const { api, hook, state, save } = page(true);
    act(() => void hook.result.current.startScenes(ASK));
    await save();
    await waitFor(() => expect(state()).toEqual({ kind: 'failed', mode: 'key-frames', message: NOT_SAVED, outcome: null }));
    expect(api.calls).toHaveLength(0);
  });

  it('does nothing on a second start while it saves and while it asks', async () => {
    const { api, flush, hook, state, save } = page();
    act(() => void hook.result.current.startScenes(ASK));
    act(() => void hook.result.current.startScenes({ mode: 'key-frames', sceneIds: ['scene-c'], basedOn: null }));
    await save();
    await waitFor(() => expect(state().kind).toBe('asking'));
    act(() => void hook.result.current.startScenes({ mode: 'key-frames', sceneIds: ['scene-c'], basedOn: null }));
    expect(state()).toMatchObject({ kind: 'asking', scenes: 2 });
    expect(flush).toHaveBeenCalledTimes(1);
    expect(api.calls).toHaveLength(1);
  });
});
