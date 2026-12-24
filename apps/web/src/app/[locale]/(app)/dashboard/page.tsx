import { withNext } from '@emk/auth/core/auth-urls';
import { redirect } from 'next/navigation';
import { currentWorkspace } from '@/lib/accounts/current-workspace';
import { hasEnvVars } from '@/lib/utils';

interface DashboardPageProps {
  params: Promise<{ locale: string }>;
}

export default async function DashboardPage({ params }: DashboardPageProps): Promise<React.JSX.Element> {
  const { locale } = await params;
  if (hasEnvVars) {
    const answer = await currentWorkspace();
    if (answer.kind === 'signed-out') redirect(withNext(`/${locale}/auth/login`, `/${locale}/dashboard`));
    if (answer.kind === 'failed') return <WorkspaceFailed />;
  }
  return (
    <div className="flex items-center justify-center min-h-screen">
      <h1 className="text-2xl font-bold">My Projects</h1>
      <p className="text-muted-foreground">TODO: Implement this page</p>
    </div>
  );
}

function WorkspaceFailed(): React.JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center gap-4 min-h-screen">
      <p role="alert">Your workspace could not be opened. Try again in a moment.</p>
      {/* An empty address is this page. A full load, so the server asks again. */}
      <a href="" className="underline underline-offset-4">
        Try again
      </a>
    </div>
  );
}
