import { randomUUID } from 'node:crypto';
import { creditsForCost } from '@emk/billing/core/credits';
import type { BillingClient, BillingFailure } from '@emk/billing/server/billing-client';
import { releaseUsage, reserveUsage, settleUsage, type UsageResult } from '@emk/billing/server/operations';
import { withinWait } from '@/lib/auth/within-wait';
import { notChecked, UsageError, type PaidRequest, type UsageMeter } from './usage-meter';

/** Who pays, for whom the request is made, and who made it. */
export interface Payer {
  organizationId: string;
  workspaceId: string;
  userId: string;
}

interface Operation {
  organizationId: string;
  operationKey: string;
}

/** One credit is 0.001 US dollars of model cost. */
export const MICROS_PER_CREDIT = 1000;
/** Longer than any request: the longest is an OpenAI answer that is asked for twice (`MODEL_WAIT_MS`). */
export const VALID_SECONDS = 1800;
/** The waits before each try to settle. The money is spent, so one failure is not the end. */
const SETTLE_WAITS_MS = [0, 1000, 3000];
/** The same call would fail again: a wrong value, no organization, or no reservation. */
const FINAL_CODE = /^(22|23)|^P0002$/;

const NO_ANSWER: BillingFailure = { kind: 'failed', code: null };

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const creditWords = (credits: number): string => `${credits.toLocaleString('en-US')} ${credits === 1 ? 'credit' : 'credits'}`;

/** The first day of the next month in UTC, as the database counts the months: "1 January". */
function nextMonthWords(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

function limitReached(credits: number, creditsLeft: number): UsageError {
  const left = creditsLeft.toLocaleString('en-US');
  return new UsageError('limit', `This can take up to ${creditWords(credits)}, and you have ${left} left. New credits come on ${nextMonthWords(new Date())}.`);
}

/** Gives the credits back. One try: a reservation that stays holds no credits after `VALID_SECONDS`. */
async function release(client: BillingClient, operation: Operation): Promise<void> {
  await withinWait(() => releaseUsage(client, operation), NO_ANSWER);
}

/** Holds the most that the request can cost. Throws a UsageError when it must not start. */
async function reserve(client: BillingClient, payer: Payer, operation: Operation, request: PaidRequest, mostMicros: number): Promise<void> {
  const credits = creditsForCost(mostMicros, MICROS_PER_CREDIT);
  const usage = { ...operation, workspaceId: payer.workspaceId, userId: payer.userId, feature: request.feature, credits, validSeconds: VALID_SECONDS };
  const asked = reserveUsage(client, usage);
  const answer = await withinWait(() => asked, NO_ANSWER);
  if (answer.kind === 'failed') {
    // Without an answer the reservation may exist. Nobody waits for this.
    if (answer.code === null) {
      void release(client, operation);
      // The reservation can also be made after that. Then it is given back again.
      asked.then((late) => (late.kind === 'reserved' ? release(client, operation) : undefined)).catch(() => {});
    }
    console.error('usage: not reserved', { code: answer.code });
    throw notChecked();
  }
  if (answer.kind === 'refused') throw limitReached(credits, answer.creditsLeft);
}

/** Books what the request cost. A failure is only logged, because the person gets the paid result either way. */
async function settle(client: BillingClient, result: UsageResult): Promise<void> {
  let code: string | null = null;
  for (const waitMs of SETTLE_WAITS_MS) {
    if (waitMs > 0) await sleep(waitMs);
    const answer = await withinWait(() => settleUsage(client, result), NO_ANSWER);
    if (answer.kind === 'settled') return;
    code = answer.code;
    if (code !== null && FINAL_CODE.test(code)) break;
  }
  const { operationKey, credits, costMicros } = result;
  console.error('usage: not settled', { operationKey, credits, costMicros, code });
}

/** Counts each request on the organization of the payer. `client` needs the service role. */
export function createBillingMeter(client: BillingClient, payer: Payer): UsageMeter {
  return {
    async run(request, work) {
      const { mostMicros, details } = request;
      if (mostMicros === null) throw new UsageError('no-price', 'This model has no known price, so it cannot be used here. Choose another one.');
      if (mostMicros === 0) return work(() => {});

      const operation = { organizationId: payer.organizationId, operationKey: randomUUID() };
      await reserve(client, payer, operation, request, mostMicros);
      let costMicros = 0;
      try {
        return await work((micros) => {
          costMicros += micros;
        });
      } finally {
        // Also when the work throws: an answer that could not be used was paid for.
        if (costMicros > 0) await settle(client, { ...operation, credits: creditsForCost(costMicros, MICROS_PER_CREDIT), costMicros, details });
        else await release(client, operation);
      }
    },
  };
}
