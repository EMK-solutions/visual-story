'use client';

import { Coins, LogIn, LogOut } from 'lucide-react';
import { useState } from 'react';
import { logInLink } from './log-in-link';
import { logOut } from './log-out';
import { useAccount } from './use-account';

const CONTROL = 'flex shrink-0 cursor-pointer items-center gap-2 rounded-md p-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent';
const NAME = 'min-w-0 flex-1 truncate px-2 text-sm';
/** The link to the credits: the name of the account, or an icon when the panel shows only icons. */
const CREDITS =
  'flex min-w-0 flex-1 items-center rounded-md px-2 text-sm hover:underline group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:p-2 group-data-[collapsible=icon]:text-sidebar-foreground group-data-[collapsible=icon]:hover:bg-sidebar-accent';
/** Text that the panel hides when it shows only icons. */
const WIDE_ONLY = 'group-data-[collapsible=icon]:hidden';

/** The account at the bottom of the left panel. Its name leads to its credits. Only icons when the panel shows icons. Nothing on a site without accounts. */
export function PanelAccount({ pathname }: { pathname: string }): React.JSX.Element | null {
  const account = useAccount();
  const [failed, setFailed] = useState(false);
  if (account.status === 'off' || account.status === 'loading') return null;
  if (account.status === 'out') {
    const link = logInLink(pathname);
    return link && (
      <a {...link} aria-label="Log in" title="Log in" className={CONTROL}>
        <LogIn className="size-4" aria-hidden />
        <span className={WIDE_ONLY}>Log in</span>
      </a>
    );
  }
  return (
    <>
      {failed ? (
        <span role="alert" className={`${NAME} ${WIDE_ONLY}`}>
          Not logged out. Try again.
        </span>
      ) : (
        <a href="/usage" aria-label={`Credits of ${account.name}`} title={`Credits of ${account.name}`} className={CREDITS}>
          <Coins className="hidden size-4 group-data-[collapsible=icon]:block" aria-hidden />
          <span className={`truncate ${WIDE_ONLY}`}>{account.name}</span>
        </a>
      )}
      <button type="button" aria-label="Log out" title={`Log out ${account.name}`} className={CONTROL} onClick={() => void logOut().then((ok) => setFailed(!ok))}>
        <LogOut className="size-4" aria-hidden />
      </button>
    </>
  );
}
