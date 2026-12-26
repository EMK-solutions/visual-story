'use client';

import { createAuthActions } from '@emk/auth/actions/create-auth-actions';
import { returnAddress } from '@emk/auth/core/auth-urls';
import { LogInForm } from '@emk/auth/ui/log-in-form';
import { SignedInPanel } from '@emk/auth/ui/signed-in-panel';
import { useMemo } from 'react';
import type { AuthSettings } from '@/lib/auth/settings';
import { storyAuthConfig } from '@/lib/auth/site-config';
import { browserAuthClient } from './browser-client';

interface LogInScreenProps {
  settings: AuthSettings;
  /** The return address from the address of the page, not checked yet. */
  next: string | null;
  /** Names the account of a visitor who is logged in. */
  account: string | null;
}

export function LogInScreen({ settings, next, account }: LogInScreenProps): React.JSX.Element {
  const { url, publishableKey } = settings;
  const { config, actions } = useMemo(() => {
    const siteConfig = storyAuthConfig(typeof window === 'undefined' ? '' : window.location.origin);
    return { config: siteConfig, actions: createAuthActions(() => browserAuthClient({ url, publishableKey }), siteConfig) };
  }, [url, publishableKey]);

  if (account !== null) {
    return <SignedInPanel actions={actions} config={config} account={account} next={next} onSignedOut={() => window.location.reload()} />;
  }
  // A full page load, so the server reads the new session.
  return <LogInForm actions={actions} config={config} next={next} onSignedIn={() => window.location.assign(returnAddress(next, config))} />;
}
