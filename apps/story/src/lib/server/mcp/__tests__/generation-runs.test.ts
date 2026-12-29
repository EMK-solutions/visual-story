import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withAppPerson } from '@/lib/auth/client-token';
import type { RunLine } from '@/lib/run-lines';
import type { AgentRequest } from '../agent-call';
import { RUN_TIMES, generationRunSchema, runStore, startRun, waitForRun, type GenerationRun, type StartedRun } from '../generation-runs';
import { ToolError } from '../tool';

const START = Date.UTC(2026, 11, 28);
const LOST = 'The storyboard could not be made.';
const DIED = 'The run stopped before its end. Look at the versions in get_storyboard. Ask the person before you start again.';

const KEPT: RunLine = {
  type: 'result',
  result: { done: true, attempts: [{ faults: ['No hint'] }, { faults: [] }], projectAttempt: 2, costUsd: 0.04, seconds: 90, saved: { version: { id: 'v1', input: {} } } },
};
const answer = (number: number, faults: number): RunLine => ({ type: 'answer', number, most: 3, faults });

let storyboards = 0;
/** A run on a storyboard no other test has: the runs are kept as long as the process lives. */
const newRequest = (): AgentRequest => ({ mode: 'key-frames', storyboardId: `story-${(storyboards += 1)}`, editionId: 'e1' });

/** The lines of a run, let go one by one. */
function madeUpRun() {
  let sink: ReadableStreamDefaultController<RunLine> | undefined;
  const stream = new ReadableStream<RunLine>({ start: (controller) => void (sink = controller) });
  async function* lines(): AsyncGenerator<RunLine, void, undefined> {
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  }
  return {
    begin: async () => lines(),
    /** Gives a line and lets the run read it. */
    say: async (line: RunLine) => {
      sink?.enqueue(line);
      await settle();
    },
    stop: () => sink?.close(),
    fail: () => sink?.error(new Error('socket at C:/secret')),
  };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

type Started = Extract<StartedRun, { kind: 'started' }>;
function started(run: StartedRun): Started {
  if (run.kind !== 'started') throw new Error('The run was not started');
  return run;
}
async function stateOf({ storyboardId }: AgentRequest): Promise<GenerationRun> {
  return generationRunSchema.parse(await runStore().read(storyboardId));
}

beforeEach(() => {
  vi.useFakeTimers({ now: START });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('startRun', () => {
  it('writes the state after each line, to the version that was kept', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    expect(run.id).toMatch(/^run-[0-9a-f]{12}$/);
    expect(await stateOf(request)).toEqual({ ...request, id: run.id, startedAt: START, seenAt: START, answers: [], outcome: null });

    await work.say({ type: 'start' });
    await work.say(answer(1, 1));
    expect(await stateOf(request)).toMatchObject({ answers: [{ number: 1, most: 3, faults: 1 }], outcome: null });
    await work.say(answer(2, 0));
    expect((await stateOf(request)).answers).toEqual([
      { number: 1, most: 3, faults: 1 },
      { number: 2, most: 3, faults: 0 },
    ]);
    expect((await stateOf(request)).outcome).toBeNull();

    await vi.advanceTimersByTimeAsync(1_500);
    await work.say(KEPT);
    await ended;
    expect(await stateOf(request)).toMatchObject({ id: run.id, seenAt: START + 1_500, answers: [{ number: 1 }, { number: 2 }], outcome: { kind: 'kept', versionId: 'v1', answers: 2, costUsd: 0.04 } });
  });

  it('gives the running one to a second start, and starts again after its end', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    const begin = vi.fn(madeUpRun().begin);
    expect(await startRun(request, begin)).toEqual({ kind: 'taken', run });
    expect(begin).not.toHaveBeenCalled();
    await work.say(KEPT);
    await ended;

    const next = madeUpRun();
    const second = started(await startRun(request, next.begin));
    expect(second.run.id).not.toBe(run.id);
    await next.say(KEPT);
    await second.ended;
  });

  it('starts one of two runs that come at the same moment, and runs of other storyboards beside it', async () => {
    const request = newRequest();
    const other = newRequest();
    const work = [madeUpRun(), madeUpRun(), madeUpRun()] as const;
    const both = await Promise.all([startRun(request, work[0].begin), startRun(request, work[1].begin), startRun(other, work[2].begin)]);
    expect(both.map(({ kind }) => kind)).toEqual(['started', 'taken', 'started']);
    await Promise.all(work.map(({ say }) => say(KEPT)));
    await Promise.all(both.map((run) => (run.kind === 'started' ? run.ended : undefined)));
  });

  it('leaves no run behind when it is refused before the first question', async () => {
    const request = newRequest();
    let id = '';
    const refused = startRun(request, async () => {
      id = (await stateOf(request)).id;
      throw new ToolError('The model has no key.');
    });
    await expect(refused).rejects.toThrow(new ToolError('The model has no key.'));
    expect(await waitForRun(request.storyboardId, id)).toBeNull();
    expect(vi.getTimerCount()).toBe(0);

    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    await work.say(KEPT);
    await ended;
  });

  it('gives signs of life while the run begins', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const beginMs = 40_000;
    const starting = startRun(request, async () => {
      await new Promise((resolve) => setTimeout(resolve, beginMs));
      return work.begin();
    });
    await vi.advanceTimersByTimeAsync(beginMs - 1);
    expect(await startRun(request, madeUpRun().begin)).toMatchObject({ kind: 'taken' });
    await vi.advanceTimersByTimeAsync(1);
    const { ended } = started(await starting);
    await work.say(KEPT);
    await ended;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives the refusal also when its place could not be given back', async () => {
    vi.spyOn(runStore(), 'drop').mockRejectedValueOnce(new Error('No connection'));
    const refused = startRun(newRequest(), async () => Promise.reject(new ToolError('The model has no key.')));
    await expect(refused).rejects.toThrow(new ToolError('The model has no key.'));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the error of a run with what it cost', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    await work.say({ type: 'error', status: 502, error: 'The model did not answer.', costUsd: 0.02 });
    await ended;
    expect((await stateOf(request)).outcome).toEqual({ kind: 'failed', error: 'The model did not answer.', costUsd: 0.02 });
  });

  it.each([
    ['lines that end early', 'stop'],
    ['lines that cannot be read', 'fail'],
  ] as const)('ends as failed after %s, without the reason', async (_name, end) => {
    const request = newRequest();
    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    await work.say(answer(1, 2));
    work[end]();
    await expect(ended).resolves.toBeUndefined();
    expect(await stateOf(request)).toMatchObject({ answers: [{ number: 1 }], outcome: { kind: 'failed', error: LOST, costUsd: null } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends as failed after a result that cannot be read', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    await work.say({ type: 'result', result: { done: true } });
    await ended;
    expect((await stateOf(request)).outcome).toEqual({ kind: 'failed', error: LOST, costUsd: null });
  });

  it('gives signs of life while no line comes, and none after the end', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    await vi.advanceTimersByTimeAsync(RUN_TIMES.silentMs * 3);
    expect((await stateOf(request)).seenAt).toBe(START + RUN_TIMES.silentMs * 3);
    expect(await startRun(request, madeUpRun().begin)).toMatchObject({ kind: 'taken' });
    await work.say(KEPT);
    await ended;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('goes on after a write that failed', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    vi.spyOn(runStore(), 'write').mockRejectedValueOnce(new Error('No connection'));
    await work.say(answer(1, 1));
    expect((await stateOf(request)).answers).toEqual([]);
    await work.say(answer(2, 0));
    expect((await stateOf(request)).answers).toHaveLength(2);
    await work.say(KEPT);
    await ended;
  });
});

describe('a write that gets no answer', () => {
  /** A run whose next `times` writes hang. `arrive` lets them through after all. */
  async function runWithHangingWrites(times: number) {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    const store = runStore();
    const { write } = store;
    const late: GenerationRun[] = [];
    const spy = vi.spyOn(store, 'write');
    for (let time = 1; time <= times; time += 1) {
      spy.mockImplementationOnce((state) => {
        late.push(state);
        return new Promise<void>(() => undefined);
      });
    }
    return { request, work, run, ended, late, arrive: () => Promise.all(late.map((state) => write(state))) };
  }

  it('does not stop the signs of life', async () => {
    const { request, work, run, ended, late } = await runWithHangingWrites(1);
    await vi.advanceTimersByTimeAsync(RUN_TIMES.silentMs + RUN_TIMES.beatMs);
    expect(late).toHaveLength(1);
    expect(await stateOf(request)).toMatchObject({ id: run.id, seenAt: Date.now() });
    expect(await startRun(request, madeUpRun().begin)).toMatchObject({ kind: 'taken' });
    await work.say(KEPT);
    await ended;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('changes nothing when it arrives after a newer state, also of the same moment', async () => {
    const { request, work, ended, arrive } = await runWithHangingWrites(1);
    await work.say(answer(1, 1));
    await work.say(KEPT);
    await vi.advanceTimersByTimeAsync(RUN_TIMES.writeMs);
    await ended;
    const last = await stateOf(request);
    expect(last).toMatchObject({ answers: [{ number: 1 }], outcome: { kind: 'kept' } });
    await arrive();
    expect(await stateOf(request)).toEqual(last);
  });

  it('leaves out what a newer state has overtaken, so the end does not wait for it', async () => {
    // A sign of life that hangs. Behind it wait an answer and the end.
    const { request, work, ended, late } = await runWithHangingWrites(4);
    await vi.advanceTimersByTimeAsync(RUN_TIMES.beatMs);
    await work.say(answer(1, 1));
    await work.say(KEPT);
    await vi.advanceTimersByTimeAsync(RUN_TIMES.silentMs - RUN_TIMES.beatMs);
    await ended;
    expect(late.map(({ outcome }) => outcome?.kind)).toEqual([undefined, 'kept', 'kept', 'kept']);
    expect(await stateOf(request)).toMatchObject({ answers: [{ number: 1 }], outcome: { kind: 'kept' } });
  });

  it('does not lose the outcome, which is written within the silence', async () => {
    // A sign of life and the first three tries of the end.
    const { request, work, ended, late } = await runWithHangingWrites(4);
    await vi.advanceTimersByTimeAsync(RUN_TIMES.beatMs);
    await work.say(KEPT);
    await vi.advanceTimersByTimeAsync(RUN_TIMES.silentMs - RUN_TIMES.beatMs);
    await ended;
    expect(late.map(({ outcome }) => outcome?.kind)).toEqual([undefined, 'kept', 'kept', 'kept']);
    expect((await stateOf(request)).outcome).toMatchObject({ kind: 'kept' });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the last write of a run', () => {
  /** A run at its end, whose next `times` writes fail. */
  async function endWithFaults(times: number) {
    const request = newRequest();
    const work = madeUpRun();
    const { ended } = started(await startRun(request, work.begin));
    const write = vi.spyOn(runStore(), 'write');
    for (let time = 1; time <= times; time += 1) write.mockRejectedValueOnce(new Error('No connection'));
    await work.say(KEPT);
    return { request, ended, write };
  }

  it('arrives after three that failed', async () => {
    const { request, ended, write } = await endWithFaults(3);
    await vi.advanceTimersByTimeAsync(6_999);
    expect(write).toHaveBeenCalledTimes(3);
    expect((await stateOf(request)).outcome).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await ended;
    expect((await stateOf(request)).outcome).toMatchObject({ kind: 'kept' });
    expect(console.error).not.toHaveBeenCalled();
  });

  it('is given up and logged after four', async () => {
    const { request, ended, write } = await endWithFaults(4);
    await vi.advanceTimersByTimeAsync(7_000);
    await expect(ended).resolves.toBeUndefined();
    expect(write).toHaveBeenCalledTimes(4);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect((await stateOf(request)).outcome).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a run that died', () => {
  it('is read as failed only after the silence, and ignored after a new one took its place', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    // The clock moves on and the timers do not: the server slept.
    vi.setSystemTime(START + RUN_TIMES.silentMs);
    expect(await startRun(request, madeUpRun().begin)).toMatchObject({ kind: 'taken' });
    vi.setSystemTime(START + RUN_TIMES.silentMs + 1);
    expect(await waitForRun(request.storyboardId, run.id)).toEqual({ ...run, outcome: { kind: 'failed', error: DIED, costUsd: null } });

    const next = madeUpRun();
    const second = started(await startRun(request, next.begin));
    await work.say(answer(1, 0));
    await work.say(KEPT);
    await ended;
    expect(await stateOf(request)).toEqual(second.run);
    expect(await waitForRun(request.storyboardId, run.id)).toBeNull();
    await next.say(KEPT);
    await second.ended;
  });
});

describe('waitForRun', () => {
  /** Whether the promise is done by now. */
  function watched(asked: Promise<GenerationRun | null>) {
    const state = { isDone: false };
    void asked.then(() => (state.isDone = true));
    return state;
  }

  it('gives a run that has ended at once', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    await work.say(KEPT);
    await ended;
    expect(await waitForRun(request.storyboardId, run.id)).toMatchObject({ id: run.id, outcome: { kind: 'kept' } });
    expect(Date.now()).toBe(START);
  });

  it('gives a run as soon as it ends', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    const asked = waitForRun(request.storyboardId, run.id);
    const state = watched(asked);
    await vi.advanceTimersByTimeAsync(10_500);
    expect(state.isDone).toBe(false);
    await work.say(KEPT);
    await ended;
    await vi.advanceTimersByTimeAsync(RUN_TIMES.lookMs);
    expect(state.isDone).toBe(true);
    expect(await asked).toMatchObject({ outcome: { kind: 'kept' } });
  });

  /** The question of an app whose token ends in so many milliseconds. */
  const askedByApp = (request: AgentRequest, run: GenerationRun, tokenMs: number) =>
    withAppPerson({ token: 'token', clientId: 'app', userId: 'ann', account: 'ann@example.test', endsAt: Date.now() + tokenMs }, () => waitForRun(request.storyboardId, run.id));

  it.each([
    ['5 seconds before the token of the app ends', 20_500, 15_500],
    ['after the usual 40 seconds when the token lasts longer', 3_600_000, 40_000],
  ])('gives a run that still works %s', async (_, tokenMs, waitedMs) => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    const asked = askedByApp(request, run, tokenMs);
    const state = watched(asked);
    await vi.advanceTimersByTimeAsync(waitedMs - 1);
    expect(state.isDone).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.isDone).toBe(true);
    expect(await asked).toMatchObject({ id: run.id, outcome: null });
    await work.say(KEPT);
    await ended;
  });

  it.each([RUN_TIMES.beforeTokenEndMs, 1_000])('reads once and does not wait when the token of the app ends in %i ms', async (tokenMs) => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    expect(await askedByApp(request, run, tokenMs)).toMatchObject({ id: run.id, outcome: null });
    expect(Date.now()).toBe(START);
    await work.say(KEPT);
    await ended;
    expect(await askedByApp(request, run, tokenMs)).toMatchObject({ outcome: { kind: 'kept' } });
  });

  it('gives a run as soon as it ends, also when the token of the app ends soon', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    const asked = askedByApp(request, run, 20_000);
    const state = watched(asked);
    await vi.advanceTimersByTimeAsync(3_500);
    await work.say(KEPT);
    await ended;
    await vi.advanceTimersByTimeAsync(RUN_TIMES.lookMs);
    expect(state.isDone).toBe(true);
    expect(await asked).toMatchObject({ outcome: { kind: 'kept' } });
  });

  it('gives a run that still works after 40 seconds', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    const asked = waitForRun(request.storyboardId, run.id);
    const state = watched(asked);
    await vi.advanceTimersByTimeAsync(39_999);
    expect(state.isDone).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.isDone).toBe(true);
    expect(await asked).toMatchObject({ id: run.id, outcome: null });
    await work.say(KEPT);
    await ended;
  });

  it('knows no other run and no storyboard without one', async () => {
    const request = newRequest();
    const work = madeUpRun();
    const { run, ended } = started(await startRun(request, work.begin));
    expect(await waitForRun(request.storyboardId, 'run-000000000000')).toBeNull();
    expect(await waitForRun('no-story', run.id)).toBeNull();
    await work.say(KEPT);
    await ended;
  });
});
