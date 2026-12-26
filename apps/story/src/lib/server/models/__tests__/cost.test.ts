import { describe, expect, it, vi } from 'vitest';
import { priceOf } from '../catalog';
import { costOf } from '..';

vi.mock('../catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../catalog')>();
  return { ...actual, priceOf: vi.fn(actual.priceOf) };
});

const usage = (inputTokens: number, outputTokens: number, cachedInputTokens: number) => ({ calls: 1, inputTokens, outputTokens, cachedInputTokens });
const sol = { provider: 'openai', model: 'gpt-6.2-sol' } as const;

describe('costOf', () => {
  it('counts input without a cached part at the input price', () => {
    expect(costOf(sol, usage(15_515, 3_514, 0))).toBe(0.0662);
  });

  it('counts the cached part of the input at its own price, once (the stored run weekly-warehouse-status)', () => {
    expect(costOf(sol, usage(15_515, 3_514, 11_848))).toBe(0.0437);
  });

  it('counts the cached part at the input price when no cached price is known', () => {
    vi.mocked(priceOf).mockReturnValueOnce({ input: 2, output: 10, source: 'test' });
    expect(costOf(sol, usage(15_515, 3_514, 11_848))).toBe(0.0662);
  });

  it('gives no cost for a model without a price', () => {
    expect(costOf({ provider: 'google', model: 'gemini-2.5-pro' }, usage(100, 100, 50))).toBeNull();
  });
});
