import { LogInScreen } from '@/components/auth/LogInScreen';
import { currentAccount } from '@/lib/auth/server';
import { authSettings } from '@/lib/auth/settings';

interface LogInPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LogInPage({ searchParams }: LogInPageProps): Promise<React.JSX.Element> {
  const settings = authSettings();
  if (settings === null) {
    return (
      <p className="rounded-md bg-white p-4 text-sm text-slate-700">
        Accounts are not set up on this site, so nobody can log in.
      </p>
    );
  }
  const { next } = await searchParams;
  return <LogInScreen settings={settings} next={typeof next === 'string' ? next : null} account={await currentAccount()} />;
}
