import { AuthCard } from '@emk/auth/ui/auth-card';
import type { ConsentProblem } from '@/lib/server/oauth-consent';

/** Instead of the question whether an app may connect. */
export function ConsentFailed({ kind }: ConsentProblem): React.JSX.Element {
  return (
    <AuthCard title="Connect an app">
      {kind === 'expired' ? (
        <p role="alert" className="text-sm">
          This request to connect has run out. Start again from your app.
        </p>
      ) : (
        <div className="text-sm">
          <p role="alert">This request could not be loaded. Try again in a moment.</p>
          {/* An empty address is this page. A full load, so the server asks again. */}
          <a href="" className="mt-4 inline-block underline underline-offset-4">
            Try again
          </a>
        </div>
      )}
    </AuthCard>
  );
}
