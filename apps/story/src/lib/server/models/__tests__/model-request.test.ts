import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VALID_SECONDS } from '../../usage/billing-meter';
import { BUSY_WITHIN_MS, MODEL_CLIENT, MODEL_WAIT_MS, repeatBusy } from '../model-request';

const headers = new Headers();
const busy = new Anthropic.APIError(529, undefined, 'overloaded', headers);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** The end of the request, with all waits over. */
async function endOf(ask: () => Promise<string>): Promise<unknown> {
  const end = repeatBusy(ask).catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  return end;
}

describe('repeatBusy', () => {
  it.each([busy, new OpenAI.RateLimitError(429, undefined, 'slow down', headers)])('asks a busy service again (%s)', async (error) => {
    const ask = vi.fn<() => Promise<string>>().mockRejectedValueOnce(error).mockRejectedValueOnce(error).mockResolvedValue('text');
    expect(await endOf(ask)).toBe('text');
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('gives up after three requests', async () => {
    const ask = vi.fn(() => Promise.reject(busy));
    expect(await endOf(ask)).toBe(busy);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['a timeout', new Anthropic.APIConnectionTimeoutError()],
    ['a lost connection', new OpenAI.APIConnectionError({ message: 'reset' })],
    ['a bad request', new OpenAI.APIError(400, undefined, 'bad', headers)],
    ['no error of a service', new Error('broken')],
  ])('never repeats after %s', async (_name, error) => {
    const ask = vi.fn(() => Promise.reject(error));
    expect(await endOf(ask)).toBe(error);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('never repeats when the service took long to refuse', async () => {
    const ask = vi.fn(() => new Promise<string>((_resolve, reject) => setTimeout(() => reject(busy), BUSY_WITHIN_MS + 1)));
    expect(await endOf(ask)).toBe(busy);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

it('lets the longest answer end before its reservation does', () => {
  // Two requests of an OpenAI answer, and before each the time in which a busy service is asked again.
  expect(2 * (MODEL_WAIT_MS + 2 * BUSY_WITHIN_MS)).toBeLessThan(VALID_SECONDS * 1000);
  expect(MODEL_CLIENT.maxRetries).toBe(0);
});
