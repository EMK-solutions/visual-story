/** The people of the trial. They log in as everybody does, with a code from an email. */
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { z } from 'zod';

/** The inbox of the trial instance `visual-story-oauth`. */
const INBOX = 'http://127.0.0.1:57324/api/v1';
const CODE = /\b\d{8}\b/;
const LOOKS = 40;
const LOOK_EVERY_MS = 250;
/** The auth server sends one email per person and second (`max_frequency`). */
export const BETWEEN_EMAILS_MS = 1_100;

const listSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const messageSchema = z.object({ Text: z.string(), HTML: z.string() });

export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function emailIds(address: string): Promise<string[]> {
  const response = await fetch(`${INBOX}/search?query=${encodeURIComponent(`to:"${address}"`)}`);
  if (!response.ok) throw new Error(`The inbox answers ${response.status}.`);
  return listSchema.parse(await response.json()).messages.map((message) => message.ID);
}

/** The text of the email that `send` causes for this address, or null when none comes. */
export async function emailCausedBy(address: string, send: () => Promise<void>): Promise<string | null> {
  const known = new Set(await emailIds(address));
  await send();
  for (let look = 0; look < LOOKS; look += 1) {
    const added = (await emailIds(address)).find((id) => !known.has(id));
    if (added !== undefined) {
      const { Text, HTML } = messageSchema.parse(await (await fetch(`${INBOX}/message/${added}`)).json());
      return `${Text}\n${HTML}`;
    }
    await pause(LOOK_EVERY_MS);
  }
  return null;
}

/** Logs this client in. A new address gets an account. */
export async function logInByCode(client: SupabaseClient, email: string): Promise<User> {
  await pause(BETWEEN_EMAILS_MS);
  const text = await emailCausedBy(email, async () => {
    const { error } = await client.auth.signInWithOtp({ email });
    if (error) throw new Error(`No code for the log-in: ${error.code ?? error.status}`);
  });
  const token = CODE.exec(text ?? '')?.[0];
  if (token === undefined) throw new Error('The email with the code did not come.');
  const { data, error } = await client.auth.verifyOtp({ email, token, type: 'email' });
  if (error || data.user === null) throw new Error(`The code was refused: ${error?.code ?? 'no user'}`);
  return data.user;
}
