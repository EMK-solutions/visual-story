import type { UsageMeter } from '../usage/usage-meter';
import { costMicrosOf } from './model-cost';
import type { ModelChoice, ModelUsage } from './types';

const usageSince = (before: ModelUsage, now: ModelUsage): ModelUsage => ({
  calls: now.calls - before.calls,
  inputTokens: now.inputTokens - before.inputTokens,
  outputTokens: now.outputTokens - before.outputTokens,
  cachedInputTokens: now.cachedInputTokens - before.cachedInputTokens,
});

/**
 * One answer of a model as one operation of the meter (ADR-021). `ask` adds its tokens to `usage`; what they cost is
 * counted, also when `ask` throws. Two calls with the same `usage` must not run at once.
 */
export function meteredCall<T>(meter: UsageMeter, choice: ModelChoice, usage: ModelUsage, mostMicros: number | null, ask: () => Promise<T>): Promise<T> {
  const { provider, model } = choice;
  return meter.run({ feature: 'model', mostMicros, details: { provider, model } }, async (paid) => {
    const before = { ...usage };
    try {
      return await ask();
    } finally {
      paid(costMicrosOf(choice, usageSince(before, usage)) ?? 0);
    }
  });
}
