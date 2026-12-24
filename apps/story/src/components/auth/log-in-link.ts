import { withNext } from '@emk/auth/core/auth-urls';
import type { MouseEvent } from 'react';
import { LOGIN_PATH } from '@/lib/auth/site-config';

interface LogInLink {
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/** The link to the log-in page that leads back here. Null on the sign-in pages themselves. */
export function logInLink(pathname: string): LogInLink | null {
  if (pathname.startsWith('/auth/')) return null;
  return {
    href: withNext(LOGIN_PATH, pathname),
    // The query is known only in the browser: the server draws some pages once for everybody.
    onClick: ({ currentTarget }) => {
      currentTarget.href = withNext(LOGIN_PATH, `${window.location.pathname}${window.location.search}`);
    },
  };
}
