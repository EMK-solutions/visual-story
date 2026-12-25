'use client';

import { AppShell, type SidebarPreferences } from '@emk/app-nav';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { PanelAccount } from './auth/PanelAccount';
import { PANEL_COOKIES } from './panel-cookies';
import { STORY_PANEL } from './panel-profile';
import { isBare } from './site-areas';

interface AppFrameProps {
  preferences: SidebarPreferences;
  children: ReactNode;
}

/**
 * The shared left panel around every page, with its header. The frame draws `<main>` and the `<h1>` of the page,
 * and the page scrolls inside it (`.app-frame` in `globals.css`).
 */
export function AppFrame({ preferences, children }: AppFrameProps): React.ReactNode {
  const pathname = usePathname() ?? '/';
  if (isBare(pathname)) return children;
  return (
    <div className="app-frame">
      <AppShell
        storagePrefix={PANEL_COOKIES}
        initialPreferences={preferences}
        brand={{ label: 'Visual Story', href: '/' }}
        profile={STORY_PANEL}
        activePath={pathname}
        sidebarFooter={<PanelAccount pathname={pathname} />}
      >
        {children}
      </AppShell>
    </div>
  );
}
