'use client';

import { createAuthActions } from '@emk/auth/actions/create-auth-actions';
import { returnAddress } from '@emk/auth/core/auth-urls';
import { LogInForm } from '@emk/auth/ui/log-in-form';
import { SignedInPanel } from '@emk/auth/ui/signed-in-panel';
import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { webAuthConfig } from '@/lib/auth/site-config';
import { createClient } from '@/lib/supabase/client';

interface LogInScreenProps {
  /** The return address from the address of the page, not checked yet. */
  next: string | null;
  /** Names the account of a visitor who is logged in. */
  account: string | null;
}

export function LogInScreen({ next, account }: LogInScreenProps): React.JSX.Element {
  const locale = useLocale();
  const { config, actions } = useMemo(() => {
    const siteConfig = webAuthConfig({ siteUrl: typeof window === 'undefined' ? '' : window.location.origin, locale });
    return { config: siteConfig, actions: createAuthActions(createClient, siteConfig) };
  }, [locale]);

  if (account !== null) {
    return <SignedInPanel actions={actions} config={config} account={account} next={next} onSignedOut={() => window.location.reload()} />;
  }
  // A full page load, so the server reads the new session.
  return <LogInForm actions={actions} config={config} next={next} onSignedIn={() => window.location.assign(returnAddress(next, config))} />;
}
