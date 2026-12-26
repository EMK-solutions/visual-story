import type { BillingClient } from '@emk/billing/server/billing-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_WAIT_MS } from '@/lib/auth/within-wait';
import { createBillingMeter } from '../billing-meter';
import { UsageError, usageFailure, type PaidRequest } from '../usage-meter';

type Answer = Awaited<ReturnType<BillingClient['rpc']>>;
type Given = Record<string, readonly (Answer | (() => Promise<Answer>))[]>;

const PAYER = { organizationId: 'organization', workspaceId: 'workspace', userId: 'person' };
const REQUEST: PaidRequest = { feature: 'model', mostMicros: 499_001, details: { provider: 'openai', model: 'test-model' } };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const NOT_CHECKED = 'Your credits could not be checked, so nothing was started. Try again in a moment.';

const ok = (data: unknown): Answer => ({ data, error: null });
const failure = (code: string): Answer => ({ data: null, error: { code, message: 'secret details of the database' } });
const RESERVED = ok([{ is_reserved: true, credits_left: 2500 }]);
const never = (): Promise<never> => new Promise(() => {});

const rpc = vi.fn<(name: string, args?: Record<string, unknown>) => PromiseLike<Answer>>();
const log = vi.spyOn(console, 'error').mockImplementation(() => {});
const meter = createBillingMeter({ rpc }, PAYER);

const calls = (): string[] => rpc.mock.calls.map(([name]) => name);
const argsOf = (name: string): Record<string, unknown>[] => rpc.mock.calls.filter((call) => call[0] === name).map((call) => call[1] ?? {});
/** What the database answers to a function: one answer for each call, the last one for all later calls. */
function answers(given: Given): void {
  const all: Given = { reserve_usage: [RESERVED], settle_usage: [ok(2400)], release_usage: [ok(null)], ...given };
  const left = new Map(Object.entries(all).map(([name, list]) => [name, [...list]]));
  rpc.mockImplementation(async (name) => {
    const list = left.get(name) ?? [];
    const answer = list.length > 1 ? list.shift() : list[0];
    if (answer === undefined) throw new Error(`No answer for ${name}`);
    return typeof answer === 'function' ? answer() : answer;
  });
}
/** The error of a run, with all waits over. */
async function errorOf(run: Promise<unknown>): Promise<unknown> {
  const caught = run.then(
    () => null,
    (error: unknown) => error,
  );
  await vi.runAllTimersAsync();
  return caught;
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00.000Z') });
  rpc.mockReset();
  log.mockClear();
  answers({});
});
afterEach(() => vi.useRealTimers());

describe('a paid request', () => {
  it('reserves the most it can cost, then books what it did cost', async () => {
    const result = await meter.run(REQUEST, async (paid) => {
      expect(calls()).toEqual(['reserve_usage']);
      paid(100_001);
      return 'the answer';
    });
    expect(result).toBe('the answer');
    expect(calls()).toEqual(['reserve_usage', 'settle_usage']);
    const [reserved] = argsOf('reserve_usage');
    expect(reserved).toEqual({
      p_tenant_id: 'organization',
      p_operation_key: expect.stringMatching(UUID),
      p_workspace_id: 'workspace',
      p_user_id: 'person',
      p_feature: 'model',
      p_credits: 500,
      p_valid_seconds: 1800,
    });
    expect(argsOf('settle_usage')).toEqual([
      { p_tenant_id: 'organization', p_operation_key: reserved.p_operation_key, p_credits: 101, p_cost_micros: 100_001, p_details: { provider: 'openai', model: 'test-model' } },
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it('has a key of its own', async () => {
    await meter.run(REQUEST, async (paid) => paid(1));
    await meter.run(REQUEST, async (paid) => paid(1));
    expect(new Set(argsOf('reserve_usage').map((args) => args.p_operation_key)).size).toBe(2);
  });

  it('adds up several costs, and books them also above what was reserved', async () => {
    await meter.run(REQUEST, async (paid) => {
      paid(400_000);
      paid(200_000);
    });
    expect(argsOf('settle_usage')).toMatchObject([{ p_credits: 600, p_cost_micros: 600_000 }]);
  });

  it.each([['nothing', () => {}], ['a cost of 0', (paid: (micros: number) => void) => paid(0)]])('gives the credits back after %s was paid', async (_name, pay) => {
    expect(await meter.run(REQUEST, async (paid) => (pay(paid), 'done'))).toBe('done');
    expect(calls()).toEqual(['reserve_usage', 'release_usage']);
    expect(argsOf('release_usage')[0].p_operation_key).toBe(argsOf('reserve_usage')[0].p_operation_key);
  });

  it('still gives the result when the credits cannot be given back', async () => {
    answers({ release_usage: [never] });
    const run = meter.run(REQUEST, async () => 'done');
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS);
    expect(await run).toBe('done');
    expect(log).not.toHaveBeenCalled();
  });
});

describe('a paid request that fails', () => {
  const broken = new Error('The model stopped.');

  it('is booked when it was paid for, and its error comes out', async () => {
    const run = meter.run(REQUEST, async (paid) => {
      paid(2000);
      throw broken;
    });
    expect(await errorOf(run)).toBe(broken);
    expect(calls()).toEqual(['reserve_usage', 'settle_usage']);
    expect(argsOf('settle_usage')).toMatchObject([{ p_credits: 2, p_cost_micros: 2000 }]);
  });

  it('gives the credits back when it cost nothing, and its error comes out', async () => {
    expect(await errorOf(meter.run(REQUEST, () => Promise.reject(broken)))).toBe(broken);
    expect(calls()).toEqual(['reserve_usage', 'release_usage']);
  });
});

describe('a request that must not start', () => {
  const work = vi.fn(async () => 'never');
  beforeEach(() => work.mockClear());
  afterEach(() => expect(work).not.toHaveBeenCalled());

  it.each([
    [120, 499_001, 'This can take up to 500 credits, and you have 120 left. New credits come on 1 January.'],
    [1200, 1_500_000, 'This can take up to 1,500 credits, and you have 1,200 left. New credits come on 1 January.'],
    [0, 1, 'This can take up to 1 credit, and you have 0 left. New credits come on 1 January.'],
  ])('says how many credits are needed and left (%i)', async (left, mostMicros, message) => {
    answers({ reserve_usage: [ok([{ is_reserved: false, credits_left: left }])] });
    const error = await errorOf(meter.run({ ...REQUEST, mostMicros }, work));
    expect(error).toBeInstanceOf(UsageError);
    expect(error).toMatchObject({ kind: 'limit', message });
    const response = usageFailure(error);
    expect([response?.status, await response?.json()]).toEqual([402, { error: message, kind: 'limit' }]);
    expect(calls()).toEqual(['reserve_usage']);
  });

  it('names the first day of the next month in UTC', async () => {
    vi.setSystemTime(new Date('2027-01-31T23:59:59.000Z'));
    answers({ reserve_usage: [ok([{ is_reserved: false, credits_left: 0 }])] });
    expect(await errorOf(meter.run(REQUEST, work))).toMatchObject({ message: expect.stringContaining('on 1 February.') });
  });

  it('is refused when the credits cannot be checked, without the reason', async () => {
    answers({ reserve_usage: [failure('55000')] });
    const error = await errorOf(meter.run(REQUEST, work));
    expect(error).toMatchObject({ kind: 'not-checked', message: NOT_CHECKED });
    expect(usageFailure(error)?.status).toBe(503);
    expect(calls()).toEqual(['reserve_usage']);
    expect(log.mock.calls).toEqual([['usage: not reserved', { code: '55000' }]]);
  });

  it('is refused after 3 seconds without an answer, and gives back what may be reserved', async () => {
    answers({ reserve_usage: [never], release_usage: [never] });
    let error: unknown = null;
    meter.run(REQUEST, work).catch((caught: unknown) => {
      error = caught;
    });
    await vi.advanceTimersByTimeAsync(ACCOUNT_WAIT_MS - 1);
    expect(error).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(error).toMatchObject({ kind: 'not-checked' });
    expect(calls()).toEqual(['reserve_usage', 'release_usage']);
    expect(argsOf('release_usage')[0].p_operation_key).toBe(argsOf('reserve_usage')[0].p_operation_key);
  });

  it.each([
    ['reserved', RESERVED, 2],
    ['refused', ok([{ is_reserved: false, credits_left: 0 }]), 1],
    ['failed', failure('55000'), 1],
  ])('gives the credits back again when the late answer is %s', async (_name, late, releases) => {
    answers({ reserve_usage: [() => new Promise((resolve) => setTimeout(() => resolve(late), ACCOUNT_WAIT_MS + 5000))] });
    const error = await errorOf(meter.run(REQUEST, work));
    expect(error).toMatchObject({ kind: 'not-checked' });
    const released = argsOf('release_usage').map((args) => args.p_operation_key);
    expect(released).toEqual(Array(releases).fill(argsOf('reserve_usage')[0].p_operation_key));
  });

  it('is refused without a known price', async () => {
    const error = await errorOf(meter.run({ ...REQUEST, mostMicros: null }, work));
    expect(error).toMatchObject({ kind: 'no-price', message: 'This model has no known price, so it cannot be used here. Choose another one.' });
    expect(usageFailure(error)?.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});

it('does not count a free request', async () => {
  expect(await meter.run({ ...REQUEST, mostMicros: 0 }, async (paid) => (paid(0), 'free'))).toBe('free');
  expect(rpc).not.toHaveBeenCalled();
});

describe('booking', () => {
  const paidRun = () => meter.run(REQUEST, async (paid) => (paid(5000), 'the answer'));

  it('is tried again after 1 and 3 seconds', async () => {
    answers({ settle_usage: [failure('57014'), failure('08006'), ok(2400)] });
    const run = paidRun();
    await vi.advanceTimersByTimeAsync(999);
    expect(argsOf('settle_usage')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(argsOf('settle_usage')).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(2999);
    expect(argsOf('settle_usage')).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await run).toBe('the answer');
    const [first, ...others] = argsOf('settle_usage');
    expect(others).toEqual([first, first]);
    expect(log).not.toHaveBeenCalled();
  });

  it('never takes the result away, and logs one line without a secret', async () => {
    answers({ settle_usage: [never] });
    const run = paidRun();
    await vi.advanceTimersByTimeAsync(3 * ACCOUNT_WAIT_MS + 4000);
    expect(await run).toBe('the answer');
    expect(argsOf('settle_usage')).toHaveLength(3);
    expect(log.mock.calls).toEqual([['usage: not settled', { operationKey: argsOf('reserve_usage')[0].p_operation_key, credits: 5, costMicros: 5000, code: null }]]);
    expect(calls()).not.toContain('release_usage');
  });

  it.each(['P0002', '22023', '22P02', '23514'])('is not tried again after %s', async (code) => {
    answers({ settle_usage: [failure(code)] });
    expect(await paidRun()).toBe('the answer');
    expect(argsOf('settle_usage')).toHaveLength(1);
    expect(log.mock.calls).toEqual([['usage: not settled', expect.objectContaining({ code })]]);
  });

  it('leaves the repeat for a deleted workspace to the package', async () => {
    answers({ settle_usage: [failure('23503')] });
    expect(await paidRun()).toBe('the answer');
    expect(argsOf('settle_usage')).toHaveLength(2);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
