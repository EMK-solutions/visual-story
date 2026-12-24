'use client';

import { AppShell, type SidebarPreferences } from '@emk/app-nav';
import type { ReactNode } from 'react';
import { PanelAccount } from './auth/PanelAccount';
import { PANEL_COOKIES } from './panel-cookies';
import { STORY_PANEL } from './panel-profile';

interface HomePanelProps {
  preferences: SidebarPreferences;
  children: ReactNode;
}

/** The shared left panel around the home page: a trial. The other pages keep the top bar (`SiteBar`). */
export function HomePanel({ preferences, children }: HomePanelProps): React.JSX.Element {
  return (
    <AppShell
      storagePrefix={PANEL_COOKIES}
      initialPreferences={preferences}
      brand={{ label: 'Visual Story', href: '/' }}
      profile={STORY_PANEL}
      activePath="/"
      sidebarFooter={<PanelAccount pathname="/" />}
    >
      {children}
    </AppShell>
  );
}
