import { readSidebarPreferences } from '@emk/app-nav';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense, type ReactNode } from 'react';
import { AppFrame } from '@/components/AppFrame';
import { PANEL_COOKIES, PANEL_DEFAULTS } from '@/components/panel-cookies';
import './project-fonts';
import './globals.css';

export const metadata: Metadata = {
  title: 'Visual Story',
  description: 'Preview a story by seeking element state on a 16:9 stage.',
};

/** The server reads the layout of the panel, so the first picture already has it. */
async function Frame({ children }: { children: ReactNode }): Promise<React.JSX.Element> {
  const preferences = readSidebarPreferences((await headers()).get('cookie') ?? '', PANEL_COOKIES, PANEL_DEFAULTS);
  return <AppFrame preferences={preferences}>{children}</AppFrame>;
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/*
          Without the boundary, some loads give other generated ids in the browser than on the server (Next.js 16.1.6,
          React 19.2.3, depending on timing), and React reports a hydration error.
        */}
        <Suspense>
          <Frame>{children}</Frame>
        </Suspense>
      </body>
    </html>
  );
}
