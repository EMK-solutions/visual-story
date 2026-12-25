'use client';

import { useState } from 'react';
import { logInLink } from './log-in-link';
import { logOut } from './log-out';
import { useAccount } from './use-account';

/** *Log in*, or the account, which leads to its credits, with *Log out*. Nothing on a site without accounts. */
export function AccountControl({ pathname }: { pathname: string }): React.JSX.Element | null {
  const account = useAccount();
  const [failed, setFailed] = useState(false);
  if (account.status === 'off' || account.status === 'loading') return null;
  if (account.status === 'out') {
    const link = logInLink(pathname);
    return link && (
      <a {...link} className="rounded px-2 py-0.5 text-slate-700 hover:bg-slate-100">
        Log in
      </a>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <a href="/usage" className="truncate text-slate-500 hover:underline" title={`Credits of ${account.name}`}>
        {account.name}
      </a>
      <button type="button" onClick={() => void logOut().then((ok) => setFailed(!ok))} className="shrink-0 cursor-pointer rounded px-2 py-0.5 text-slate-700 hover:bg-slate-100">
        Log out
      </button>
      {failed ? (
        <span role="alert" className="text-red-700">
          Not logged out. Try again.
        </span>
      ) : null}
    </div>
  );
}
