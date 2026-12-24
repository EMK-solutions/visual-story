import { readSidebarPreferences } from '@emk/app-nav';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { HomePanel } from '@/components/HomePanel';
import { PANEL_COOKIES } from '@/components/panel-cookies';
import { Player } from '@/components/Player';

/** The server reads the layout of the panel, so the first picture already has it. */
async function Home(): Promise<React.JSX.Element> {
  const preferences = readSidebarPreferences((await headers()).get('cookie') ?? '', PANEL_COOKIES);
  return (
    <HomePanel preferences={preferences}>
      <Player />
    </HomePanel>
  );
}

/**
 * Without the boundary, some loads give other generated ids in the browser than on the server (Next.js 16.1.6,
 * React 19.2.3, depending on timing), and React reports a hydration error.
 */
export default function Page(): React.JSX.Element {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
