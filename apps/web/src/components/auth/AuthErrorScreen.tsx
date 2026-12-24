'use client';

import type { AuthErrorKey } from '@emk/auth/core/auth-error';
import { AuthErrorPanel } from '@emk/auth/ui/auth-error-panel';
import { useLocale } from 'next-intl';
import { useEffect } from 'react';
import { webAuthConfig } from '@/lib/auth/site-config';

export function AuthErrorScreen({ reason, next }: { reason: AuthErrorKey; next: string | null }): React.JSX.Element {
  const locale = useLocale();
  // Supabase also puts its own error text after the #, and a browser keeps that part through a redirect.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
    }
  }, []);
  return <AuthErrorPanel reason={reason} linkType={null} next={next} config={webAuthConfig({ siteUrl: '', locale })} />;
}
