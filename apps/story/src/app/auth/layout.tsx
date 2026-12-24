import type { ReactNode } from 'react';
import { AuthTexts } from '@/components/auth/AuthTexts';

/** The frame and the texts of the sign-in pages. */
export default function AuthLayout({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <main className="flex justify-center px-4 py-10 sm:py-20">
      <div className="w-full max-w-sm">
        <AuthTexts>{children}</AuthTexts>
      </div>
    </main>
  );
}
