/**
 * Row m of the trial: whether a program with the token of an app gets a token that no longer names the app, or a session
 * of its own. With the settings of `supabase/config.toml` every way is refused. The rules in the database and in the app
 * must hold without them, so the trial can also run with the second factor switched on.
 */
import { createHmac } from 'node:crypto';

export interface AuthAnswer {
  status: number;
  short: string;
  body: Record<string, unknown>;
}

/** A plain request to the auth server: method, path, token, body. */
export type AskAuth = (method: string, path: string, token: string | null, body?: object) => Promise<AuthAnswer>;

export type FactorAnswer = { kind: 'refused'; reason: string } | { kind: 'token'; token: string; renewalToken: string };

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

/** The code that an authenticator app shows for this secret now (RFC 6238). */
function codeOf(secret: string): string {
  const bits = [...secret.replace(/=+$/, '')].map((letter) => BASE32.indexOf(letter).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / STEP_SECONDS)));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = (hash.at(-1) ?? 0) & 0xf;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS).padStart(DIGITS, '0');
}

const textAt = (body: Record<string, unknown>, key: string): string => (typeof body[key] === 'string' ? body[key] : '');

/** Adds a second factor with this token and verifies it. */
export async function addFactor(ask: AskAuth, token: string): Promise<FactorAnswer> {
  const enrolled = await ask('POST', '/factors', token, { factor_type: 'totp', friendly_name: 'trial' });
  if (enrolled.status >= 400) return { kind: 'refused', reason: `/factors ${enrolled.short}` };
  const id = textAt(enrolled.body, 'id');
  const totp = enrolled.body.totp as Record<string, unknown>;
  const challenge = await ask('POST', `/factors/${id}/challenge`, token, {});
  const verified = await ask('POST', `/factors/${id}/verify`, token, { challenge_id: textAt(challenge.body, 'id'), code: codeOf(textAt(totp, 'secret')) });
  if (verified.status >= 400) return { kind: 'refused', reason: `verify ${verified.short}` };
  return { kind: 'token', token: textAt(verified.body, 'access_token'), renewalToken: textAt(verified.body, 'refresh_token') };
}

/** The other addresses of the auth server that take the token of a person or give one out. None may give a token. */
export async function askOtherWays(ask: AskAuth, token: string): Promise<{ ok: boolean; seen: string }> {
  const phone = '4915550001234';
  const ways: [string, string, string, string | null, object?][] = [
    ['factor by phone', 'POST', '/factors', token, { factor_type: 'phone', phone, friendly_name: 'p' }],
    ['factor by key', 'POST', '/factors', token, { factor_type: 'webauthn', friendly_name: 'w' }],
    ['recovery codes', 'POST', '/factors/recovery-codes', token, {}],
    ['passkey', 'POST', '/passkeys/registration/options', token, {}],
    ['log-in by passkey', 'POST', '/passkeys/authentication/options', null, {}],
    ['linking', 'GET', '/user/identities/authorize?provider=google&skip_http_redirect=true', token],
    ['linking by id token', 'POST', '/token?grant_type=id_token', token, { provider: 'google', id_token: 'x', link_identity: true }],
    ['wallet', 'POST', '/token?grant_type=web3', token, { chain: 'ethereum', message: 'x', signature: 'x' }],
    ['anonymous', 'POST', '/signup', token, {}],
    ['log-in by phone', 'POST', '/otp', token, { phone }],
    ['making a link', 'POST', '/admin/generate_link', token, { type: 'magiclink', email: 'x@example.test' }],
  ];
  const answers: { what: string; answer: AuthAnswer }[] = [];
  for (const [what, method, path, sent, body] of ways) answers.push({ what, answer: await ask(method, path, sent, body) });
  const open = answers.filter(({ answer }) => answer.status < 400 || 'access_token' in answer.body);
  return { ok: open.length === 0, seen: answers.map(({ what, answer }) => `${what} ${answer.short}`).join(', ') };
}

/** Two calls that are open to an app: they may answer, but not with a token. */
export async function askQuietWays(ask: AskAuth, token: string): Promise<{ ok: boolean; seen: string }> {
  const again = await ask('GET', '/reauthenticate', token);
  const number = await ask('PUT', '/user', token, { phone: '4915550001234' });
  const byNumber = await ask('POST', '/verify', null, { type: 'phone_change', phone: '4915550001234', token: '000000' });
  const hasToken = [again, number, byNumber].some(({ body }) => 'access_token' in body);
  return { ok: !hasToken, seen: `code to confirm it is you ${again.short}, a phone number ${number.short}, its confirmation ${byNumber.short}: ${hasToken ? 'A TOKEN CAME' : 'no token'}` };
}
