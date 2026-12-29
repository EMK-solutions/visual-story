import type { ReactNode } from 'react';

/** The frame of the sign-in pages. */
export default function OAuthLayout({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <main className="flex justify-center px-4 py-10 sm:py-20">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
