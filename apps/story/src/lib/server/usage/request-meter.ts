import { isWorkspaceMember } from '@emk/accounts/core/account-access';
import type { BillingClient } from '@emk/billing/server/billing-client';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { currentWorkspace } from '@/lib/accounts/current-workspace';
import { loginRequired, NEEDS_ACCOUNT } from '@/lib/auth/access';
import { currentPerson } from '@/lib/auth/server';
import { authSettings } from '@/lib/auth/settings';
import { createBillingMeter } from './billing-meter';
import { FREE_METER, notChecked, usageAnswer, type UsageMeter } from './usage-meter';

const NO_GUESTS = { error: 'Guests cannot make anything here.' } as const;

/** The client that may count usage, or null without the secret key. No other file reads this key. Never log it. */
function billingClient(): BillingClient | null {
  const settings = authSettings();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (settings === null || !secretKey) return null;
  return createClient(settings.url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

const needsAccount = (): NextResponse => NextResponse.json(NEEDS_ACCOUNT, { status: 401 });

/**
 * The meter of this request, or the answer that refuses it. Call it once, before the work starts.
 * The organization of the person's current workspace pays.
 */
export async function usageMeter(): Promise<UsageMeter | NextResponse> {
  if (!loginRequired()) return FREE_METER;
  const answer = await currentWorkspace();
  if (answer.kind === 'signed-out') return needsAccount();
  if (answer.kind === 'failed') return usageAnswer(notChecked());
  const person = await currentPerson();
  if (person.kind === 'signed-out') return needsAccount();
  if (person.kind === 'failed') return usageAnswer(notChecked());
  const client = billingClient();
  if (client === null) {
    console.error('usage: the server has no secret key, so no paid request can start');
    return usageAnswer(notChecked());
  }
  const { workspaceId, organizationId, access } = answer.workspace;
  if (!isWorkspaceMember(access)) return NextResponse.json(NO_GUESTS, { status: 403 });
  return createBillingMeter(client, { organizationId, workspaceId, userId: person.id });
}
