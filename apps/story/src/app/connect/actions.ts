'use server';

import { revalidatePath } from 'next/cache';
import { disconnectApp } from '@/lib/server/connected-apps';

/** Whether the app is out. Anybody can call an action with anything: `disconnectApp` checks the id and the session. */
export async function disconnect(clientId: string): Promise<boolean> {
  const isOut = await disconnectApp(clientId);
  if (isOut) revalidatePath('/connect');
  return isOut;
}
