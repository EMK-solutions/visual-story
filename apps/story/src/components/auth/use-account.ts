'use client';

import { useEffect, useState } from 'react';
import { authSettings } from '@/lib/auth/settings';
import { browserAuthClient } from './browser-client';

export type Account =
  /** The site has no accounts. */
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'in'; name: string };

/** Who is logged in, from the stored session. Only for what the page shows: the server decides what is allowed. */
export function useAccount(): Account {
  const [account, setAccount] = useState<Account>(authSettings() === null ? { status: 'off' } : { status: 'loading' });
  useEffect(() => {
    const settings = authSettings();
    if (settings === null) return;
    const { data } = browserAuthClient(settings).auth.onAuthStateChange((_event, session) => {
      setAccount(session ? { status: 'in', name: session.user.email || session.user.id } : { status: 'out' });
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return account;
}
