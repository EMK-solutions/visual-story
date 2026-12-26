import { authMessagesFor } from '@emk/auth/messages';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';

interface AuthLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

/** The frame and the texts of the sign-in pages. */
export default async function AuthLayout({ children, params }: AuthLayoutProps): Promise<React.JSX.Element> {
  const { locale } = await params;
  return (
    <div className="flex w-full justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <NextIntlClientProvider messages={{ auth: authMessagesFor(locale) }}>{children}</NextIntlClientProvider>
      </div>
    </div>
  );
}
