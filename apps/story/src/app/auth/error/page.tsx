import { parseAuthErrorKey } from '@emk/auth/core/auth-error';
import { AuthErrorScreen } from '@/components/auth/AuthErrorScreen';

interface AuthErrorPageProps {
  searchParams: Promise<{ reason?: string | string[]; next?: string | string[] }>;
}

const one = (value: string | string[] | undefined): string | null => (typeof value === 'string' ? value : null);

/** `?reason=` picks one of our texts. Text from the address is never shown. */
export default async function AuthErrorPage({ searchParams }: AuthErrorPageProps): Promise<React.JSX.Element> {
  const { reason, next } = await searchParams;
  return <AuthErrorScreen reason={parseAuthErrorKey(one(reason))} next={one(next)} />;
}
