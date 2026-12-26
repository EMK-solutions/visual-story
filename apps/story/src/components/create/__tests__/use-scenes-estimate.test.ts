// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScenesEstimate } from '@/lib/storyboard-estimate';
import type { ScenesAsk } from '../studio-api';
import { ESTIMATE_DELAY_MS, useScenesEstimate } from '../use-scenes-estimate';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';

const ROUTE = `GET /api/storyboards/${DOC_ID}/estimate`;
const answerOf = (segments: number): ScenesEstimate => ({ problem: null, segments, estimate: null });
const ask = (...sceneIds: string[]): ScenesAsk => ({ mode: 'key-frames', sceneIds, basedOn: 'v1' });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The hook with a route whose answers the test gives, in any order. */
function show(first: ScenesAsk | null, flush: () => Promise<void> = async () => undefined) {
  const answers: ((response: Response) => void)[] = [];
  const api = fakeApi({ [ROUTE]: () => new Promise<Response>((resolve) => void answers.push(resolve)) });
  const hook = renderHook(({ asked }: { asked: ScenesAsk | null }) => useScenesEstimate(DOC_ID, 'e1', asked, flush), { initialProps: { asked: first } });
  return {
    api,
    state: () => hook.result.current,
    tick: (asked: ScenesAsk | null) => hook.rerender({ asked }),
    rest: (ms = ESTIMATE_DELAY_MS) => act(() => vi.advanceTimersByTimeAsync(ms)),
    answer: (index: number, response: Response) =>
      act(async () => {
        answers[index]?.(response);
        await vi.advanceTimersByTimeAsync(0);
      }),
  };
}

describe('useScenesEstimate', () => {
  it('asks nothing without scenes', async () => {
    const { api, state, rest } = show(null);
    await rest(1_000);
    expect(state()).toEqual({ status: 'none' });
    expect(api.calls).toHaveLength(0);
  });

  it('asks once for three quick ticks, for the last one', async () => {
    const { api, state, tick, rest, answer } = show(ask('a'));
    await rest(100);
    tick(ask('a', 'b'));
    await rest(100);
    tick(ask('a', 'b', 'c'));
    await rest(ESTIMATE_DELAY_MS - 1);
    expect(api.calls).toHaveLength(0);
    await rest(1);
    expect(api.calls.map((call) => call.url)).toEqual([`/api/storyboards/${DOC_ID}/estimate?scenes=a,b,c&base=v1&edition=e1`]);
    await answer(0, jsonResponse(answerOf(3)));
    expect(state()).toEqual({ status: 'ready', answer: answerOf(3) });
  });

  it('is loading at once after a new ask, and asks nothing again for the same scenes', async () => {
    const { api, state, tick, rest, answer } = show(ask('a'));
    expect(state()).toEqual({ status: 'loading' });
    await rest();
    await answer(0, jsonResponse(answerOf(1)));
    tick(ask('a'));
    await rest();
    expect(state()).toEqual({ status: 'ready', answer: answerOf(1) });
    expect(api.calls).toHaveLength(1);
    tick(ask('a', 'b'));
    expect(state()).toEqual({ status: 'loading' });
    tick({ ...ask('a', 'b'), basedOn: null });
    expect(state()).toEqual({ status: 'loading' });
    tick(null);
    expect(state()).toEqual({ status: 'none' });
    await rest();
    expect(api.calls).toHaveLength(1);
  });

  it('drops an answer to an older ask that comes late', async () => {
    const { state, tick, rest, answer } = show(ask('a'));
    await rest();
    tick(ask('b', 'c'));
    await rest();
    await answer(1, jsonResponse(answerOf(2)));
    await answer(0, jsonResponse(answerOf(9)));
    expect(state()).toEqual({ status: 'ready', answer: answerOf(2) });
  });

  it('saves before it asks, and asks nothing for scenes that changed during the save', async () => {
    const saved: (() => void)[] = [];
    const flush = vi.fn(() => new Promise<void>((resolve) => void saved.push(resolve)));
    const { api, tick, rest } = show(ask('a'), flush);
    await rest();
    expect(flush).toHaveBeenCalledTimes(1);
    expect(api.calls).toHaveLength(0);
    tick(ask('b'));
    saved[0]?.();
    await rest();
    expect(api.calls).toHaveLength(0);
    saved[1]?.();
    await rest(0);
    expect(api.calls.map((call) => call.url)).toEqual([`/api/storyboards/${DOC_ID}/estimate?scenes=b&base=v1&edition=e1`]);
  });

  it('gives the sentence of a failure', async () => {
    const { state, rest, answer } = show(ask('a'));
    await rest();
    await answer(0, jsonResponse({ error: 'The guide could not be loaded.' }, 500));
    expect(state()).toEqual({ status: 'failed', message: 'The guide could not be loaded.' });
  });
});
