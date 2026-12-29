import { SESSION_COOKIE } from '../settings';

/** Made-up tokens of a project that does not exist. Nothing signs them, so only a mocked auth server takes them. */

export const PROJECT_URL = 'https://project.example';
export const APP_ID = '5b0c0a52-9a50-4c1c-8a4e-1f6a3c2b7d10';
export const ANN = { id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11', email: 'ann@example.test' };

const HOUR = 3600;
const encoded = (value: unknown): string => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const inAnHour = (): number => Math.floor(Date.now() / 1000) + HOUR;

/** A token with this payload, a string as it is. */
export const tokenWith = (payload: unknown): string => `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded(payload)}.${encoded('no signature')}`;

/** The token of an app that this person allowed. */
export const appToken = (userId: string = ANN.id): string => tokenWith({ sub: userId, role: 'authenticated', exp: inAnHour(), client_id: APP_ID });
/** The token of a log-in in the browser. */
export const browserToken = (userId: string = ANN.id): string => tokenWith({ sub: userId, role: 'authenticated', exp: inAnHour() });

/** The value of the session cookie that holds this token. */
export function sessionValue(token: string): string {
  const session = { access_token: token, refresh_token: 'renewal', token_type: 'bearer', expires_in: HOUR, expires_at: inAnHour(), user: { id: ANN.id } };
  return `base64-${encoded(session)}`;
}
export const sessionCookies = (token: string): { name: string; value: string }[] => [{ name: SESSION_COOKIE, value: sessionValue(token) }];
