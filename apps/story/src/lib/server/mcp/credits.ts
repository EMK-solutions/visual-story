import { creditsForCost, microsFromUsd } from '@emk/billing/core/credits';
import { MICROS_PER_CREDIT } from '@/lib/server/usage/billing-meter';

/** US dollars of model cost as credits, rounded up; null: not known. */
export const creditsOf = (usd: number | null): number | null => (usd === null ? null : creditsForCost(microsFromUsd(usd), MICROS_PER_CREDIT));
