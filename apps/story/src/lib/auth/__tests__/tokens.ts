import { SESSION_COOKIE } from '../settings';

/** Made-up tokens of a project that does not exist. Nothing signs them, so only a mocked auth server takes them. */

export const PROJECT_URL = 'https://project.example';
export const APP_ID = '5b0c0a52-9a50-4c1c-8a4e-1f6a3c2b7d10';
export const ANN = { id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11', email: 'ann@example.test' };

const HOUR = 3600;
const encoded = (value: unknown): string => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const endIn = (seconds: number): number => Math.floor(Date.now() / 1000) + seconds;
const inAnHour = (): number => endIn(HOUR);

/** A token with this payload, a string as it is. */
export const tokenWith = (payload: unknown): string => `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded(payload)}.${encoded('no signature')}`;

/** The token of an app that this person allowed. `seconds`: until its end. */
export const appToken = (userId: string = ANN.id, seconds: number = HOUR): string => tokenWith({ sub: userId, role: 'authenticated', exp: endIn(seconds), client_id: APP_ID });
/** The token of a log-in in the browser. */
export const browserToken = (userId: string = ANN.id): string => tokenWith({ sub: userId, role: 'authenticated', exp: inAnHour() });

/** A token of the same person after a second factor, as the auth server makes it also from the session of an app: without `client_id`. */
export const secondFactorToken = (claims: object = { aal: 'aal2', amr: [{ method: 'totp', timestamp: 1 }, { method: 'otp', timestamp: 1 }] }): string =>
  tokenWith({ sub: ANN.id, role: 'authenticated', exp: inAnHour(), ...claims });

/** The value of the session cookie that holds this token. */
export function sessionValue(token: string): string {
  const session = { access_token: token, refresh_token: 'renewal', token_type: 'bearer', expires_in: HOUR, expires_at: inAnHour(), user: { id: ANN.id } };
  return `base64-${encoded(session)}`;
}
export const sessionCookies = (token: string): { name: string; value: string }[] => [{ name: SESSION_COOKIE, value: sessionValue(token) }];
