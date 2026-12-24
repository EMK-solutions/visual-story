import type { UsageMeter } from '../usage/usage-meter';
import { costMicrosOf, usageSince } from './model-cost';
import type { ModelChoice, ModelUsage } from './types';

/**
 * One answer of a model as one operation of the meter (ADR-021). `ask` adds its tokens to `usage`; what they cost is
 * counted, also when `ask` throws. An answer without token counts costs the most it can. Two calls with the same `usage` must not run at once.
 */
export function meteredCall<T>(meter: UsageMeter, choice: ModelChoice, usage: ModelUsage, mostMicros: number | null, ask: () => Promise<T>): Promise<T> {
  const { provider, model } = choice;
  return meter.run({ feature: 'model', mostMicros, details: { provider, model } }, async (paid) => {
    const before = { ...usage };
    try {
      return await ask();
    } finally {
      const added = usageSince(before, usage);
      const cost = costMicrosOf(choice, added) ?? 0;
      paid(added.uncounted ? Math.max(cost, mostMicros ?? 0) : cost);
    }
  });
}
