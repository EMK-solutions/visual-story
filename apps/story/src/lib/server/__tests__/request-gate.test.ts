import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GateStopped, LIMIT_WAIT_MS, MAX_LIMIT_WAITS, createRequestGate } from '../request-gate';

class Refused extends Error {}

const refuse = (): Promise<string> => Promise.reject(new Refused('limit'));
const answer = (text: string) => (): Promise<string> => Promise.resolve(text);

function setUp() {
  const onWaiting = vi.fn<(isWaiting: boolean) => void>();
  return { onWaiting, gate: createRequestGate({ isLimit: (error) => error instanceof Refused, onWaiting }) };
}
/** The outcome as a value, so that no rejection is left unhandled while timers run. */
const outcome = (promise: Promise<unknown>): Promise<unknown> => promise.catch((error: unknown) => error);
const settle = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0);
const said = (onWaiting: ReturnType<typeof setUp>['onWaiting']): boolean[] => onWaiting.mock.calls.map(([isWaiting]) => isWaiting);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createRequestGate', () => {
  it('passes an answer on', async () => {
    const { gate, onWaiting } = setUp();
    await expect(gate.run(answer('sound'))).resolves.toBe('sound');
    expect(onWaiting).not.toHaveBeenCalled();
  });

  it('throws another error at once', async () => {
    const { gate, onWaiting } = setUp();
    const error = new Error('broken');
    await expect(gate.run(() => Promise.reject(error))).rejects.toBe(error);
    expect(onWaiting).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('repeats a refused request after the wait, and not before', async () => {
    const { gate, onWaiting } = setUp();
    const request = vi.fn(answer('sound')).mockImplementationOnce(refuse);
    const result = gate.run(request);
    await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS - 1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(said(onWaiting)).toEqual([true]);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe('sound');
    expect(request).toHaveBeenCalledTimes(2);
    expect(said(onWaiting)).toEqual([true, false]);
  });

  it('shares one wait between requests refused one after the other', async () => {
    const { gate, onWaiting } = setUp();
    const early = vi.fn(answer('early')).mockImplementationOnce(refuse);
    const late = vi.fn(answer('late')).mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      return refuse();
    });
    const results = Promise.all([gate.run(early), gate.run(late)]);
    await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS);
    await expect(results).resolves.toEqual(['early', 'late']);
    expect(said(onWaiting)).toEqual([true, false]);
  });

  it('holds up a new request during a wait', async () => {
    const { gate } = setUp();
    const first = gate.run(vi.fn(answer('first')).mockImplementationOnce(refuse));
    await settle();
    const request = vi.fn(answer('second'));
    const second = gate.run(request);
    await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS - 1);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(Promise.all([first, second])).resolves.toEqual(['first', 'second']);
  });

  it('goes on for ever while there is a success between the refusals', async () => {
    const { gate, onWaiting } = setUp();
    const rounds = MAX_LIMIT_WAITS + 3;
    for (let round = 0; round < rounds; round += 1) {
      const result = gate.run(vi.fn(answer('sound')).mockImplementationOnce(refuse));
      await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS);
      await expect(result).resolves.toBe('sound');
    }
    expect(onWaiting).toHaveBeenCalledTimes(2 * rounds);
  });

  it('throws the fourth refusal in a row, after three waits', async () => {
    const { gate, onWaiting } = setUp();
    const request = vi.fn(refuse);
    const result = outcome(gate.run(request));
    await vi.advanceTimersByTimeAsync(MAX_LIMIT_WAITS * LIMIT_WAIT_MS - 1);
    expect(request).toHaveBeenCalledTimes(MAX_LIMIT_WAITS);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBeInstanceOf(Refused);
    expect(request).toHaveBeenCalledTimes(MAX_LIMIT_WAITS + 1);
    expect(said(onWaiting)).toEqual([true, false, true, false, true, false]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends a wait for all when it is stopped', async () => {
    const { gate, onWaiting } = setUp();
    const refused = vi.fn(refuse);
    const held = vi.fn(answer('held'));
    const first = outcome(gate.run(refused));
    await settle();
    const second = outcome(gate.run(held));
    gate.stop();
    expect(await first).toBeInstanceOf(GateStopped);
    expect(await second).toBeInstanceOf(GateStopped);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(held).not.toHaveBeenCalled();
    expect(said(onWaiting)).toEqual([true, false]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('still runs a request after a stop, but does not wait for a refused one', async () => {
    const { gate, onWaiting } = setUp();
    gate.stop();
    await expect(gate.run(answer('sound'))).resolves.toBe('sound');
    await expect(gate.run(refuse)).rejects.toBeInstanceOf(GateStopped);
    expect(onWaiting).not.toHaveBeenCalled();
  });
});
