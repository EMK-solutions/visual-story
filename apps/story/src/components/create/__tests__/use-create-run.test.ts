// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUN_LOST } from '../read-run';
import { useCreateRun } from '../use-create-run';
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
  const hook = renderHook(() => useCreateRun({ storyboardId: DOC_ID, flush: async () => undefined, hasUnsaved: () => false, onKept }));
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

  it('sets nothing for an answer after the unmount', async () => {
    const { run, onKept, hook, state, finish } = await startUpdate();
    const before = state();
    hook.unmount();
    run.send(answer(1, 0));
    run.send(result());
    await finish();
    expect(state()).toBe(before);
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
