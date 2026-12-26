import { createAuthActions } from '@emk/auth/actions/create-auth-actions';
import { authSettings } from '@/lib/auth/settings';
import { storyAuthConfig } from '@/lib/auth/site-config';
import { browserAuthClient } from './browser-client';

/** Ends the session on this device. The reload shows what is left: a locked page goes to the log-in page. */
export async function logOut(): Promise<boolean> {
  const settings = authSettings();
  if (settings === null) return false;
  const result = await createAuthActions(() => browserAuthClient(settings), storyAuthConfig('')).signOut();
  if (result.ok) window.location.reload();
  return result.ok;
}
