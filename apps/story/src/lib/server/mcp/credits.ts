import { creditsForCost, microsFromUsd } from '@emk/billing/core/credits';
import { loginRequired } from '@/lib/auth/access';
import { MICROS_PER_CREDIT } from '@/lib/server/usage/billing-meter';

/** US dollars of model cost as credits, rounded up; null: not known. */
export const creditsOf = (usd: number | null): number | null => (usd === null ? null : creditsForCost(microsFromUsd(usd), MICROS_PER_CREDIT));

/** What a credit is; a server without a log-in counts none. */
export const creditNote = (): string =>
  loginRequired()
    ? '1 credit is 0.001 US dollars of model cost.'
    : 'This server counts no credits, but the provider of the model is paid: 1 credit stands for 0.001 US dollars.';
