'use client';

import { authMessagesFor } from '@emk/auth/messages';
import type { ReactNode } from 'react';
import { IntlProvider } from 'use-intl';

/** The texts of the shared sign-in forms. The app itself is in English only. */
export function AuthTexts({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <IntlProvider locale="en" messages={{ auth: authMessagesFor('en') }} timeZone="UTC">
      {children}
    </IntlProvider>
  );
}
