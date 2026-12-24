import { LogInScreen } from '@/components/auth/LogInScreen';
import { getUser } from '@/lib/supabase/server';
import { hasEnvVars } from '@/lib/utils';

interface LogInPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LogInPage({ searchParams }: LogInPageProps): Promise<React.JSX.Element> {
  if (!hasEnvVars) {
    return <p className="text-sm text-muted-foreground">Accounts are not set up on this site, so nobody can log in.</p>;
  }
  const { next } = await searchParams;
  const user = await getUser();
  return <LogInScreen next={typeof next === 'string' ? next : null} account={user ? user.email || user.id : null} />;
}
