import type { AuthError, SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { createServerAuthClient, hasPerson } from '@/lib/auth/server';
import { withinWait } from '@/lib/auth/within-wait';

/** The outside apps that a person allowed (ADR-027), read and taken away with the person's own session in the cookie. */

export interface ConnectedApp {
  clientId: string;
  name: string;
  /** ISO time. */
  connectedAt: string;
}

export type ConnectedAppsAnswer = { kind: 'ready'; apps: ConnectedApp[] } | { kind: 'failed' };

const FAILED: ConnectedAppsAnswer = { kind: 'failed' };
const NOT_CONNECTED = 404;
const clientIdSchema = z.uuid();

const logged = (what: string, { name, status, code }: AuthError): void => console.error(`oauth: ${what}`, { name, status, code });

/** Runs `ask` with the client of the person. `fallback` without a session, or when no answer comes in time. */
async function asPerson<T>(ask: (client: SupabaseClient) => Promise<T>, fallback: T): Promise<T> {
  // Outside `withinWait`, because Next.js reads from its error that a page needs the request.
  const client = await createServerAuthClient();
  if (client === null) return fallback;
  return withinWait(async () => ((await hasPerson(client)) ? ask(client) : fallback), fallback);
}

/** The newest first. */
export function connectedApps(): Promise<ConnectedAppsAnswer> {
  return asPerson<ConnectedAppsAnswer>(async ({ auth }) => {
    const { data, error } = await auth.oauth.listGrants();
    if (error) {
      logged('the connected apps were not read', error);
      return FAILED;
    }
    const apps = data.map(({ client, granted_at }) => ({ clientId: client.id, name: client.name, connectedAt: granted_at }));
    return { kind: 'ready', apps: apps.sort((a, b) => Date.parse(b.connectedAt) - Date.parse(a.connectedAt)) };
  }, FAILED);
}

/** Whether the app is out. Its token and its renewal end at once. */
export async function disconnectApp(clientId: unknown): Promise<boolean> {
  const id = clientIdSchema.safeParse(clientId);
  if (!id.success) return false;
  return asPerson(async ({ auth }) => {
    const { error } = await auth.oauth.revokeGrant({ clientId: id.data });
    // Disconnected already, in another tab for example.
    if (error === null || error.status === NOT_CONNECTED) return true;
    logged('an app was not disconnected', error);
    return false;
  }, false);
}
