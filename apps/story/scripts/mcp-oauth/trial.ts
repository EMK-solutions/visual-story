/**
 * The trial of the MCP sign-in (P4.1): a script plays the client, and asks the auth server and the database the
 * questions a to m of docs/product-modules/story/plans/mcp-server/P4-hosted.md. One line per question, never a token.
 *
 *   pnpm --filter @visual-flow/story mcp-oauth-trial
 *   pnpm --filter @visual-flow/story mcp-oauth-trial --server http://localhost:3101/api/mcp
 *   pnpm --filter @visual-flow/story mcp-oauth-trial --server http://localhost:3101/api/mcp --open
 *   pnpm --filter @visual-flow/story mcp-oauth-trial --way
 *
 * With `--way` two people walk the whole way against a running app (`way-check.ts`).
 * With `--open` a person plays the consent in a browser (`open-connect.ts`).
 * With `--server` it checks a running app instead (`app-check.ts`), and changes no rule and no other client.
 *
 * Only against the instance `visual-story-oauth` on this computer. Environment: NEXT_PUBLIC_SUPABASE_URL,
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY. It makes two accounts per run, and Ben is the one whose
 * account it attacks. The database rules of *Design 6* and *7* are tried as `trial_…` objects and taken away at the end;
 * when the migration has brought the real ones, the trial uses those, and leaves out what was seen without them.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createAuthServerClient } from '@emk/auth/server/create-auth-server-client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { callbackAddress } from '../../src/lib/server/mcp-clients';
import { checkApp, checkFactorToken, type CheckedPerson } from './app-check';
import { addFactor, askOtherWays, askQuietWays } from './factor-check';
import {
  claimsOf,
  discover,
  exchangeCode,
  OAuthRefusal,
  renew,
  startAuthorization,
  type AuthServer,
  type Tokens,
} from './oauth-client';
import { openConnect } from './open-connect';
import { BETWEEN_EMAILS_MS, emailCausedBy, logInByCode, pause } from './people';
import { ACCOUNT_TABLES, isClosed, MAKE_RULES, REMOVE_RULES } from './trial-rules';
import { checkWay, type WayApp, type WayPerson } from './way-check';

const TRIAL_PROJECT = 'http://127.0.0.1:57321';
const TRIAL_DATABASE = 'supabase_db_visual-story-oauth';
const MCP_SERVER = 'http://localhost:3101/api/mcp';
const COOKIE = 'trial-auth';
/** Longer than `refresh_token_reuse_interval`. */
const AFTER_REUSE_MS = 11_500;
const TOKEN_SECONDS = 3600;

type ClientKey = 'claude' | 'codex';
const NAMES: Record<ClientKey, WayApp> = { claude: 'Claude Code', codex: 'Codex' };
const CALLBACKS: Record<ClientKey, string> = {
  claude: callbackAddress('claude-code', MCP_SERVER),
  codex: callbackAddress('codex', MCP_SERVER),
};

interface Person {
  name: string;
  id: string;
  email: string;
  browser: SupabaseClient;
  workspaceId: string;
  storyId: string;
}

interface Trial {
  server: AuthServer;
  clients: Record<ClientKey, string>;
  ann: Person;
  ben: Person;
  /** False: the migration has brought the rules, so nothing can be seen without them. */
  canTryWithoutRules: boolean;
}

/** `ok` undefined: only a note, it decides nothing. */
interface Fact {
  ok?: boolean;
  seen: string;
}

interface Question {
  letter: string;
  isStop: boolean;
  ask(trial: Trial): Promise<Fact[]>;
}

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
};
const publishableKey = (): string => env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
const withoutStorage = { auth: { persistSession: false, autoRefreshToken: false } };
const newBrowser = (): SupabaseClient => createClient(TRIAL_PROJECT, publishableKey(), withoutStorage);
const appClient = (token: string): SupabaseClient =>
  createClient(TRIAL_PROJECT, publishableKey(), { accessToken: async () => token });
/** Also the key of an admin: only for the two clients. */
const admin = (): SupabaseClient => createClient(TRIAL_PROJECT, env('SUPABASE_SECRET_KEY'), withoutStorage);

function sql(text: string): string {
  const command = ['exec', '-i', TRIAL_DATABASE, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'];
  return execFileSync('docker', command, { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

/** What a call that should be refused gives: its reason, or null when it went through. */
async function refusal(call: () => Promise<unknown>): Promise<string | null> {
  try {
    await call();
    return null;
  } catch (error) {
    if (error instanceof OAuthRefusal) return error.message;
    throw error;
  }
}

async function refused(what: string, call: () => Promise<unknown>): Promise<Fact> {
  const reason = await refusal(call);
  return { ok: reason !== null, seen: `${what}: ${reason ?? 'WENT THROUGH'}` };
}

interface AccountAnswer {
  status: number;
  /** The status and the error code. */
  short: string;
  body: Record<string, unknown>;
}

/** A plain request to the auth server, as any program with the token can send it. */
async function account(method: string, path: string, token: string | null, body?: object): Promise<AccountAnswer> {
  const response = await fetch(`${TRIAL_PROJECT}/auth/v1${path}`, {
    method,
    headers: {
      apikey: publishableKey(),
      'content-type': 'application/json',
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const answer: unknown = await response.json().catch(() => ({}));
  const fields = typeof answer === 'object' && answer !== null ? (answer as Record<string, unknown>) : {};
  const code = fields.error_code ?? fields.error;
  return { status: response.status, short: [response.status, code].filter(Boolean).join(' '), body: fields };
}

interface Consent {
  code: string;
  /** False: the server gave a code at once. */
  wasAsked: boolean;
}

/** The part of the person: opens the consent address and allows the app. */
async function consent(browser: SupabaseClient, authorizationId: string, state: string): Promise<Consent> {
  const details = await browser.auth.oauth.getAuthorizationDetails(authorizationId);
  if (details.error) throw new Error(`The consent was not loaded: ${details.error.code ?? details.error.status}`);
  const wasAsked = 'authorization_id' in details.data;
  let address = 'redirect_url' in details.data ? details.data.redirect_url : null;
  if (address === null) {
    const answer = await browser.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true });
    if (answer.error) throw new Error(`The consent was refused: ${answer.error.code ?? answer.error.status}`);
    address = answer.data.redirect_url;
  }
  const answer = new URL(address).searchParams;
  const code = answer.get('code');
  if (code === null || answer.get('state') !== state) throw new Error('The callback has no code, or another state.');
  return { code, wasAsked };
}

interface Started extends Consent {
  verifier: string;
  key: ClientKey;
}

async function start(trial: Trial, person: Person, key: ClientKey, scope = 'email', resource?: string): Promise<Started> {
  const input = { server: trial.server, clientId: trial.clients[key], redirectUri: CALLBACKS[key], scope, resource };
  const { authorizationId, verifier, state } = await startAuthorization(input);
  return { ...(await consent(person.browser, authorizationId, state)), verifier, key };
}

const finish = (trial: Trial, { key, code, verifier }: Started, resource?: string): Promise<Tokens> =>
  exchangeCode({ server: trial.server, clientId: trial.clients[key], redirectUri: CALLBACKS[key], code, verifier, resource });

const connect = async (trial: Trial, person: Person, key: ClientKey): Promise<Tokens> =>
  finish(trial, await start(trial, person, key));

const renewAs = (trial: Trial, key: ClientKey, tokens: Tokens): Promise<Tokens> =>
  renew({ server: trial.server, clientId: trial.clients[key], refreshToken: tokens.refreshToken ?? '' });

// ---- The people and the clients

async function makePerson(name: string, stamp: string): Promise<Person> {
  const email = `${name}-${stamp}@example.test`;
  const browser = newBrowser();
  const { id } = await logInByCode(browser, email);
  const access = await browser.rpc('ensure_personal_access').single<{ workspace_id: string }>();
  if (access.error) throw new Error(`No workspace: ${access.error.code}`);
  const workspaceId = access.data.workspace_id;
  const story = { workspace_id: workspaceId, slug: 'first', name: `Story of ${name}`, document: {}, created_by_user_id: id };
  const added = await browser.from('stories').insert(story).select('id').single<{ id: string }>();
  if (added.error) throw new Error(`No story: ${added.error.code}`);
  return { name, id, email, browser, workspaceId, storyId: added.data.id };
}

/** What Ann has besides her story, so an empty answer means something. */
async function addContent({ browser, id, workspaceId, storyId }: Person): Promise<void> {
  const presentation = await browser.from('presentations').insert({ workspace_id: workspaceId, created_by_user_id: id, name: 'Quarter' });
  const run = await browser.from('story_voice_runs').insert({ story_id: storyId, state: {}, is_running: false });
  const words = await browser.from('story_recording_words').insert({ story_id: storyId, recording_id: 'r1', words: [] });
  const voice = await browser.from('story_voices').insert({ story_id: storyId, document: {} });
  const sound = await browser.storage.from('story-sounds').upload(`${workspaceId}/${storyId}/r1.wav`, new Uint8Array(64), { contentType: 'audio/wav' });
  const failed = [presentation, run, words, voice, sound].find((answer) => answer.error !== null);
  if (failed) throw new Error(`The content of Ann was not added: ${failed.error?.message}`);
}

/** The client as it was entered before, or a new one. */
async function knownClient(key: ClientKey): Promise<string> {
  const { oauth } = admin().auth.admin;
  const listed = await oauth.listClients();
  if (listed.error) throw new Error(`The clients were not listed: ${listed.error.code}`);
  const known = (listed.data.clients ?? []).find(({ client_name, redirect_uris }) => client_name === NAMES[key] && redirect_uris.includes(CALLBACKS[key]));
  return known?.client_id ?? enterClient(key);
}

async function enterClient(key: ClientKey): Promise<string> {
  const { data, error } = await admin().auth.admin.oauth.createClient({
    client_name: NAMES[key],
    redirect_uris: [CALLBACKS[key]],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    scope: 'email',
    token_endpoint_auth_method: 'none',
  });
  if (error) throw new Error(`${NAMES[key]} was not entered: ${error.code ?? error.message}`);
  if (data.client_type !== 'public' || data.client_secret) throw new Error(`${NAMES[key]} is not a public client.`);
  return data.client_id;
}

async function enterClients(): Promise<Record<ClientKey, string>> {
  const { oauth } = admin().auth.admin;
  const listed = await oauth.listClients();
  if (listed.error) throw new Error(`The clients were not listed: ${listed.error.code}`);
  // A project without any client answers without the list, although the type promises one.
  for (const old of listed.data.clients ?? []) await oauth.deleteClient(old.client_id);
  return { claude: await enterClient('claude'), codex: await enterClient('codex') };
}

// ---- The questions

async function askClients({ clients }: Trial): Promise<Fact[]> {
  const wanted = { client_name: 'Stranger', redirect_uris: ['http://localhost:1/callback'], token_endpoint_auth_method: 'none' };
  const register = await account('POST', '/oauth/clients/register', null, wanted);
  const create = await account('POST', '/admin/oauth/clients', null, wanted);
  return [
    { ok: clients.claude !== clients.codex, seen: 'two public clients entered, two ids, no secret' },
    { ok: register.status >= 400, seen: `registering without the secret key: ${register.short}` },
    { ok: create.status >= 400, seen: `the admin address without it: ${create.short}` },
  ];
}

async function askCallback(trial: Trial): Promise<Fact[]> {
  const begin = (key: ClientKey, redirectUri: string) => () =>
    startAuthorization({ server: trial.server, clientId: trial.clients[key], redirectUri, scope: 'email' });
  const exact = await Promise.all([refusal(begin('claude', CALLBACKS.claude)), refusal(begin('codex', CALLBACKS.codex))]);
  const wrong: [string, ClientKey, string][] = [
    ['another port', 'claude', 'http://localhost:21420/callback'],
    ['127.0.0.1 for localhost', 'claude', 'http://127.0.0.1:21418/callback'],
    ['another path', 'claude', 'http://localhost:21418/other'],
    ['a slash more', 'claude', `${CALLBACKS.claude}/`],
    ['Codex on another port', 'codex', CALLBACKS.codex.replace('21419', '21420')],
    ['Codex with localhost', 'codex', CALLBACKS.codex.replace('127.0.0.1', 'localhost')],
    ['Codex without its id', 'codex', 'http://127.0.0.1:21419/callback'],
  ];
  const reasons = await Promise.all(wrong.map(async ([what, key, address]) => ({ what, reason: await refusal(begin(key, address)) })));
  const passed = reasons.filter(({ reason }) => reason === null).map(({ what }) => what);
  const started = await start(trial, trial.ann, 'claude');
  const swapped = await refused('another address when the code is exchanged', () =>
    exchangeCode({ server: trial.server, clientId: trial.clients.claude, redirectUri: 'http://localhost:21420/callback', code: started.code, verifier: started.verifier }));
  return [
    { ok: exact.every((reason) => reason === null), seen: 'both exact addresses pass' },
    { ok: passed.length === 0, seen: passed.length === 0 ? `all ${wrong.length} other addresses refused: ${reasons[0]?.reason}` : `PASSED: ${passed.join(', ')}` },
    swapped,
  ];
}

async function askCode(trial: Trial): Promise<Fact[]> {
  const first = await start(trial, trial.ann, 'claude');
  const wrong = await refused('wrong verifier', () => finish(trial, { ...first, verifier: randomBytes(32).toString('base64url') }));
  const retried = await refusal(() => finish(trial, first));
  const second = await start(trial, trial.ann, 'claude');
  const tokens = await finish(trial, second);
  const again = await refused('second use', () => finish(trial, second));
  const stillThere = await appClient(tokens.accessToken).from('stories').select('id');
  const { data } = await newBrowser().auth.getUser(tokens.accessToken);
  const address = new URL(trial.server.authorizationEndpoint);
  address.search = new URLSearchParams({ response_type: 'code', client_id: trial.clients.claude, redirect_uri: CALLBACKS.claude, scope: 'email' }).toString();
  const plain = await fetch(address, { redirect: 'manual' });
  const answer = `${plain.status} ${plain.headers.get('location') ?? ''} ${await plain.text()}`;
  return [
    wrong,
    { seen: `the right verifier after a wrong one: ${retried ?? 'still works'}` },
    again,
    { seen: `the token of the first use ${stillThere.error === null && data.user ? 'goes on' : 'is ended'} after a second use` },
    { ok: !answer.includes('authorization_id'), seen: 'without PKCE no authorization' },
  ];
}

async function askClaims(trial: Trial): Promise<Fact[]> {
  const facts: Fact[] = [];
  for (const key of ['claude', 'codex'] as const) {
    const { accessToken, refreshToken } = await connect(trial, trial.ann, key);
    const claims = claimsOf(accessToken);
    const seconds = Number(claims.exp) - Math.floor(Date.now() / 1000);
    const isRight = claims.client_id === trial.clients[key] && claims.sub === trial.ann.id && claims.role === 'authenticated';
    facts.push({
      ok: isRight && Math.abs(seconds - TOKEN_SECONDS) <= 5 && refreshToken !== null,
      seen: `${NAMES[key]}: client_id and sub ${isRight ? 'right' : 'WRONG'}, role ${String(claims.role)}, aud ${String(claims.aud)}, ends in ${TOKEN_SECONDS} s${Math.abs(seconds - TOKEN_SECONDS) <= 5 ? '' : ` (NO: ${seconds})`}, with a renewal token`,
    });
    const { alg } = JSON.parse(Buffer.from(accessToken.split('.')[0] ?? '', 'base64url').toString('utf8')) as { alg?: string };
    if (key === 'claude') facts.push({ seen: `signed with ${alg}; claims: ${Object.keys(claims).sort().join(', ')}` });
  }
  return facts;
}

async function askScope(trial: Trial): Promise<Fact[]> {
  const started = await start(trial, trial.ann, 'claude', 'email', MCP_SERVER);
  const tokens = await finish(trial, started, MCP_SERVER);
  const claims = claimsOf(tokens.accessToken);
  const withOpenId = await refusal(async () => finish(trial, await start(trial, trial.ann, 'claude', 'openid email')));
  const unknown = await refusal(async () => finish(trial, await start(trial, trial.ann, 'claude', 'email stories')));
  return [
    { ok: tokens.accessToken !== '', seen: 'scope email with resource (at authorize and at token): a token, no error' },
    { ok: !tokens.hasIdToken, seen: 'no id token' },
    { seen: `resource is ${claims.aud === MCP_SERVER ? 'the aud' : 'ignored: aud stays authenticated'}` },
    { seen: `openid here: ${withOpenId ?? 'works'}; a scope that is not known: ${unknown ?? 'works'}` },
  ];
}

async function askRenewal(trial: Trial): Promise<Fact[]> {
  const same = (tokens: Tokens): boolean => {
    const claims = claimsOf(tokens.accessToken);
    return claims.client_id === trial.clients.claude && claims.sub === trial.ann.id;
  };
  const first = await connect(trial, trial.ann, 'claude');
  const other = await refused("with the other client's id", () => renewAs(trial, 'codex', first));
  const next = await renewAs(trial, 'claude', first);
  const pair = await Promise.allSettled([renewAs(trial, 'claude', next), renewAs(trial, 'claude', next)]);
  const newest = pair.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  await pause(AFTER_REUSE_MS);
  const old = await refused('the old renewal token after 10 s', () => renewAs(trial, 'claude', first));
  const last = newest[1] ?? next;
  const afterOld = await refusal(() => renewAs(trial, 'claude', last));
  const { data } = await newBrowser().auth.getUser(last.accessToken);

  // The address for browser sessions knows no client. Whatever it gives must not be a way out of the rules for apps.
  const second = await connect(trial, trial.ann, 'claude');
  const direct = await account('POST', '/token?grant_type=refresh_token', null, { refresh_token: second.refreshToken });
  const token = direct.body.access_token;
  const keepsClient = typeof token === 'string' && claimsOf(token).client_id === trial.clients.claude;
  return [
    { ok: same(next) && next.accessToken !== first.accessToken, seen: 'a new token, same person, with client_id' },
    other,
    { ok: newest.length === 2 && newest.every(same), seen: `two at the same time: ${newest.length} of 2 work` },
    old,
    { seen: `after that try the newest renewal token ${afterOld === null ? 'still works' : `fails (${afterOld})`}, its access token ${data.user ? 'is good' : 'is refused'}` },
    { ok: typeof token !== 'string' || keepsClient, seen: `at the address for browser sessions: ${typeof token === 'string' ? `a token ${keepsClient ? 'with' : 'WITHOUT'} client_id` : direct.short}` },
  ];
}

async function askRows(trial: Trial): Promise<Fact[]> {
  const { ann, ben } = trial;
  const app = appClient((await connect(trial, ann, 'claude')).accessToken);
  const { data } = await app.from('stories').select('id');
  const ids = (data ?? []).map((row) => String(row.id));
  const row = { workspace_id: ben.workspaceId, slug: 'foreign', name: 'Foreign', document: {}, created_by_user_id: ann.id };
  const insert = await app.from('stories').insert(row);
  const update = await app.from('stories').update({ name: 'Taken' }).eq('id', ben.storyId).select('id');
  return [
    { ok: ids.includes(ann.storyId) && !ids.includes(ben.storyId), seen: `reads ${ids.length} story, Ann's own, not Ben's` },
    { ok: insert.error !== null, seen: `adding to Ben's workspace: ${insert.error?.code ?? 'WENT THROUGH'}` },
    { ok: update.data?.length === 0, seen: `changing Ben's story: ${update.data?.length ?? update.error?.code} rows` },
  ];
}

const closedTables = (): string[] =>
  sql(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('authenticated', oid, 'select') order by 1`)
    .split(/\r?\n/)
    .filter(isClosed);

/** Those of these tables in which this client sees rows. */
async function tablesWithRows(client: SupabaseClient, tables: readonly string[] = closedTables()): Promise<string[]> {
  const seen = await Promise.all(tables.map(async (table) => {
    const { data } = await client.from(table).select('*').limit(1);
    return data !== null && data.length > 0 ? [table] : [];
  }));
  return seen.flat();
}

/** The account tables: read as the person reads them, and every way to write refused. */
async function askAccounts(app: SupabaseClient, { id, workspaceId }: Person): Promise<Fact[]> {
  const read = await tablesWithRows(app, ACCOUNT_TABLES);
  const { data: members } = await app.from('workspace_members').select('user_id');
  const isOwn = members?.length === 1 && members[0]?.user_id === id;
  const writes = await Promise.all(ACCOUNT_TABLES.flatMap((table) => {
    const [column, value] = table.endsWith('_members') ? ['user_id', id] : ['id', randomUUID()];
    const row: Record<string, unknown> = { [column]: value };
    return [
      app.from(table).insert(row),
      app.from(table).update({ created_at: new Date().toISOString() }).eq(column, value),
      app.from(table).delete().eq(column, value),
    ];
  }));
  const renamed = await app.from('workspaces').update({ name: 'Taken' }).eq('id', workspaceId);
  const passed = [...writes, renamed].filter(({ error }) => error?.code !== '42501').length;
  return [
    { ok: read.length === ACCOUNT_TABLES.length && isOwn, seen: `account tables: ${read.length} of ${ACCOUNT_TABLES.length} read, only the own workspace` },
    { ok: passed === 0, seen: `writing there: ${passed === 0 ? 'refused in every way' : `${passed} WAYS NOT REFUSED`}` },
  ];
}

/** What works on a sound: listing, reading, a signed address, adding. */
async function soundWays(client: SupabaseClient, { workspaceId, storyId }: Person): Promise<string[]> {
  const bucket = client.storage.from('story-sounds');
  const folder = `${workspaceId}/${storyId}`;
  const listed = await bucket.list(folder);
  const file = await bucket.download(`${folder}/r1.wav`);
  const signed = await bucket.createSignedUrl(`${folder}/r1.wav`, 60);
  const added = await bucket.upload(`${folder}/${randomUUID()}.wav`, new Uint8Array(64), { contentType: 'audio/wav' });
  return [
    ...(listed.data?.length ? ['list'] : []),
    ...(file.data ? ['read'] : []),
    ...(signed.data ? ['signed address'] : []),
    ...(added.data ? ['add'] : []),
  ];
}

const words = (list: string[]): string => list.join(', ') || 'nothing';

async function askPolicies(trial: Trial): Promise<Fact[]> {
  const { ann, canTryWithoutRules } = trial;
  const app = appClient((await connect(trial, ann, 'claude')).accessToken);
  const facts: Fact[] = [];
  if (canTryWithoutRules) {
    facts.push({ seen: `without the policies the token sees rows in ${words(await tablesWithRows(app))}; sound: ${words(await soundWays(app, ann))}` });
    sql(MAKE_RULES);
  }
  const [appTables, browserTables] = [await tablesWithRows(app), await tablesWithRows(ann.browser)];
  const [appSound, browserSound] = [await soundWays(app, ann), await soundWays(ann.browser, ann)];
  const named = ['presentations', 'profiles'].every((table) => browserTables.includes(table));
  const presentation = await app.from('presentations').insert({ workspace_id: ann.workspaceId, created_by_user_id: ann.id, name: 'By an app' });
  const access = await app.rpc('ensure_personal_access').single<{ workspace_id: string }>();
  const story = await app.from('stories').select('revision').eq('id', ann.storyId).single<{ revision: number }>();
  const saved = await app.rpc('save_story', {
    p_story_id: ann.storyId,
    p_revision: story.data?.revision,
    p_name: 'Saved by an app',
    p_document: {},
    p_versions: [{ version_id: 'v1', answer: 'x' }],
  });
  const kept = await app.from('story_versions').select('version_id').eq('story_id', ann.storyId);
  return [...facts, ...[
    { ok: appTables.length === 0, seen: `with them: ${closedTables().length} closed tables, rows in ${words(appTables)}` },
    { ok: named, seen: `the browser session sees rows in ${words(browserTables)}` },
    { ok: appSound.length === 0 && browserSound.length === 4, seen: `sound: token ${words(appSound)}, browser ${words(browserSound)}` },
    { ok: presentation.error !== null, seen: `adding a presentation: ${presentation.error?.code ?? 'WENT THROUGH'}` },
    { ok: access.data?.workspace_id === ann.workspaceId, seen: `ensure_personal_access ${access.error?.code ?? 'works'}` },
    { ok: saved.data === true && kept.data?.length === 1, seen: `save_story with a version ${saved.error?.code ?? 'works'}` },
  ], ...(await askAccounts(app, ann)), ...(await askWrites(app, ann))];
}

/** What an app may not do with stories, although the person may. */
async function askWrites(app: SupabaseClient, { storyId }: Person): Promise<Fact[]> {
  const stories = await app.from('stories').delete().eq('id', storyId).select('id');
  const versions = await app.from('story_versions').delete().eq('story_id', storyId).select('version_id');
  const voices = await app.from('story_voices').update({ revision: 9 }).eq('story_id', storyId).select('story_id');
  const added = await app.from('story_recording_words').insert({ story_id: storyId, recording_id: 'r2', words: [] });
  const read = await app.from('story_voices').select('story_id');
  const gone = [stories, versions, voices].reduce((sum, answer) => sum + (answer.data?.length ?? 0), 0);
  return [
    { ok: gone === 0, seen: `deleting a story or version, changing a voice: ${gone} rows` },
    { ok: added.error !== null && read.data?.length === 1, seen: `voices can be read; adding words: ${added.error?.code ?? 'WENT THROUGH'}` },
  ];
}

const logsInWith = async (email: string, password: string): Promise<boolean> =>
  (await newBrowser().auth.signInWithPassword({ email, password })).error === null;
const isLoggedIn = async (client: SupabaseClient): Promise<boolean> => (await client.auth.getUser()).data.user !== null;
const logInAgain = async (person: Person): Promise<void> => void (await logInByCode(person.browser, person.email));

/** Starts an email change with the token and says yes only in the new mailbox. */
async function tryEmailChange(token: string, person: Person): Promise<Fact> {
  const wanted = `moved-${randomBytes(4).toString('hex')}@example.test`;
  await pause(BETWEEN_EMAILS_MS);
  let asked = '';
  const text = await emailCausedBy(wanted, async () => {
    asked = (await account('PUT', '/user', token, { email: wanted })).short;
  });
  const link = /http:\/\/127\.0\.0\.1:57321\/auth\/v1\/verify\?[^\s"')\]]+/.exec((text ?? '').replaceAll('&amp;', '&'))?.[0];
  const opened = link === undefined ? null : await fetch(link, { redirect: 'manual' });
  const said = new URLSearchParams(new URL(opened?.headers.get('location') ?? 'http://none').hash.slice(1)).get('message');
  const now = sql(`select email from auth.users where id = '${person.id}'`);
  return {
    ok: now === person.email && opened !== null,
    seen: `new email: ${asked}, ${opened === null ? 'NO EMAIL CAME' : `yes in the new mailbox (${said ?? 'no message'})`}, the address ${now === person.email ? 'did not change' : 'CHANGED'}`,
  };
}

/** What a program with the token can do to the account of Ben when nothing stops it. */
async function attackWithoutRules(trial: Trial): Promise<Fact[]> {
  const { ben } = trial;
  const { accessToken } = await connect(trial, ben, 'claude');
  const password = randomBytes(18).toString('base64url');
  const set = await account('PUT', '/user', accessToken, { password });
  const isGood = await logsInWith(ben.email, password);
  const isThrownOut = !(await isLoggedIn(ben.browser));
  await logInAgain(ben);
  const factor = await account('POST', '/factors', accessToken, { factor_type: 'totp', friendly_name: 'x' });
  const passkey = await account('POST', '/passkeys/registration/options', accessToken, {});
  const link = await account('GET', '/user/identities/authorize?provider=google', accessToken);
  const email = await tryEmailChange(accessToken, ben);
  const grants = await fetch(`${TRIAL_PROJECT}/auth/v1/user/oauth/grants`, { headers: { apikey: publishableKey(), authorization: `Bearer ${accessToken}` } });
  const { authorizationId } = await startAuthorization({ server: trial.server, clientId: trial.clients.codex, redirectUri: CALLBACKS.codex, scope: 'email' });
  await account('GET', `/oauth/authorizations/${authorizationId}`, accessToken);
  const allowed = await account('POST', `/oauth/authorizations/${authorizationId}/consent`, accessToken, { action: 'approve' });
  const { error } = await ben.browser.auth.oauth.revokeGrant({ clientId: trial.clients.claude });
  const outlives = error === null && (await logsInWith(ben.email, password));
  return [
    { seen: `BEFORE: password: ${set.short}, log-in with it ${isGood ? 'works' : 'fails'}, the browser session ${isThrownOut ? 'is ended' : 'goes on'}, after Disconnect it ${outlives ? 'still works' : 'fails'}` },
    { ...email, seen: `before: ${email.seen}` },
    { seen: `/factors ${factor.short}; passkey ${passkey.short}; linking Google ${link.short}; list of grants ${grants.status}; allowing Codex for the person ${allowed.short}` },
  ];
}

/**
 * Makes the account of Ben anew: first a stranger who knows only his address signs up with a password, then Ben logs in
 * with a code for the first time. Says whether the stranger can log in.
 */
async function signUpBeforeFirstCode(ben: Person, password: string): Promise<boolean> {
  const { error } = await admin().auth.admin.deleteUser(ben.id);
  if (error) throw new Error(`Ben was not deleted: ${error.code ?? error.message}`);
  await newBrowser().auth.signUp({ email: ben.email, password });
  await logInByCode(ben.browser, ben.email);
  return logsInWith(ben.email, password);
}

async function askAccount(trial: Trial): Promise<Fact[]> {
  const { ben, canTryWithoutRules } = trial;
  const before = canTryWithoutRules ? await attackWithoutRules(trial) : [];
  if (canTryWithoutRules) sql(MAKE_RULES);
  const { accessToken } = await connect(trial, ben, 'claude');
  const password = randomBytes(18).toString('base64url');
  const set = await account('PUT', '/user', accessToken, { password });
  const byBrowser = await ben.browser.auth.updateUser({ password });
  const isGood = await logsInWith(ben.email, password);
  const name = await account('PUT', '/user', accessToken, { data: { name: 'Changed by an app' } });
  const email = await tryEmailChange(accessToken, ben);
  const logout = await account('POST', '/logout?scope=global', accessToken);
  const isOut = !(await isLoggedIn(ben.browser));
  await logInAgain(ben);
  const known = await isLoggedIn(ben.browser);
  const isOpen = await signUpBeforeFirstCode(ben, password);
  return [...before,
    { ok: set.status >= 400, seen: `WITH THE TRIGGER: password with the token: ${set.short}` },
    { ok: byBrowser.error !== null, seen: `with a browser session: ${byBrowser.error?.status ?? 'WENT THROUGH'}` },
    { ok: !isGood, seen: `log-in with it ${isGood ? 'WORKS' : 'fails'}` },
    email,
    { seen: `new name: ${name.short}; /logout for all: ${logout.short}, the browser session ${isOut ? 'is ended' : 'goes on'}` },
    { ok: known, seen: 'log-in by code works for a known and a new address' },
    { ok: !isOpen, seen: `a password given at /signup before the first code ${isOpen ? 'WORKS after it, the trigger does not see it' : 'does not work after it'}` },
  ];
}

async function askRevoke(trial: Trial): Promise<Fact[]> {
  const { ann } = trial;
  const tokens = await connect(trial, ann, 'claude');
  const other = await connect(trial, ann, 'codex');
  const listed = await ann.browser.auth.oauth.listGrants();
  const { error } = await ann.browser.auth.oauth.revokeGrant({ clientId: trial.clients.claude });
  const after = await newBrowser().auth.getUser(tokens.accessToken);
  const renewal = await refused('renewal', () => renewAs(trial, 'claude', tokens));
  const data = await appClient(tokens.accessToken).from('stories').select('id');
  const otherUser = await newBrowser().auth.getUser(other.accessToken);
  return [
    { ok: listed.data?.length === 2, seen: `listGrants names ${listed.data?.map((grant) => grant.client.name).sort().join(' and ')}` },
    { ok: error === null && after.data.user === null, seen: `getUser at once: ${after.data.user ? 'STILL A USER' : after.error?.name}` },
    renewal,
    { ok: await isLoggedIn(ann.browser), seen: 'the browser session goes on' },
    { ok: otherUser.data.user !== null, seen: 'the other app goes on' },
    { seen: `the data API ${data.data?.length ? 'still takes the token' : 'refuses the token'}` },
  ];
}

async function askSecond(trial: Trial): Promise<Fact[]> {
  const first = await start(trial, trial.ann, 'claude');
  const second = await start(trial, trial.ann, 'claude');
  const tokens = await finish(trial, second);
  const wider = await start(trial, trial.ann, 'claude', 'email profile');
  return [
    { ok: first.wasAsked, seen: 'after a revoke the question comes again' },
    { ok: !second.wasAsked && tokens.accessToken !== '', seen: 'the second connect gives a code without a question' },
    { seen: `with one more scope ${wider.wasAsked ? 'it asks again' : 'it does not ask either'}` },
  ];
}

async function askCookie(trial: Trial): Promise<Fact[]> {
  const tokens = await connect(trial, trial.ann, 'claude');
  const jar = new Map<string, string>();
  const site = () => createAuthServerClient({
    url: TRIAL_PROJECT,
    publishableKey: publishableKey(),
    cookieName: COOKIE,
    secure: false,
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (changed) => changed.forEach(({ name, value }) => (value === '' ? jar.delete(name) : jar.set(name, value))),
    },
  });
  await site().auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken ?? '' });
  const claims = await site().auth.getClaims();
  const user = await site().auth.getUser();
  const names = claims.data?.claims.client_id === trial.clients.claude;
  const renewed = await site().auth.refreshSession();
  const token = renewed.data.session?.access_token;
  const kept = token !== undefined && claimsOf(token).client_id === trial.clients.claude;
  return [
    { ok: true, seen: `in the cookie getClaims ${claims.data ? 'accepts' : 'refuses'} it, getUser ${user.data.user ? 'accepts' : 'refuses'} it` },
    { ok: claims.data === null || names, seen: `the claims ${names ? 'show' : 'DO NOT SHOW'} client_id` },
    { ok: token === undefined || kept, seen: `renewed from the cookie: ${token === undefined ? renewed.error?.code ?? 'refused' : `a token ${kept ? 'with' : 'WITHOUT'} client_id`}` },
  ];
}

/** Whether an app gets a token that no longer names it, and what that one reaches. Last: it ends Ann's browser session. */
async function askFactor(trial: Trial): Promise<Fact[]> {
  const { ann } = trial;
  if (trial.canTryWithoutRules) sql(MAKE_RULES);
  const { accessToken } = await connect(trial, ann, 'claude');
  const facts: Fact[] = [await askOtherWays(account, accessToken), await askQuietWays(account, accessToken)];
  const factor = await addFactor(account, accessToken);
  if (factor.kind === 'refused') return [...facts, { ok: true, seen: `second factor refused: ${factor.reason}` }];
  const claims = claimsOf(factor.token);
  const app = appClient(factor.token);
  const presentation = await app.from('presentations').insert({ workspace_id: ann.workspaceId, created_by_user_id: ann.id, name: 'By an app' });
  const [tables, sound] = [await tablesWithRows(app), await soundWays(app, ann)];
  const renewed = await account('POST', '/token?grant_type=refresh_token', null, { refresh_token: factor.renewalToken });
  const writes = await askWrites(app, ann);
  await account('POST', '/logout?scope=local', factor.token);
  const after = [...(await tablesWithRows(app)), ...(await soundWays(app, ann))];
  return [
    ...facts,
    { seen: `second factor added: the new token has ${claims.client_id === undefined ? 'NO client_id' : 'client_id'}, aal ${String(claims.aal)}` },
    { ok: tables.length === 0 && sound.length === 0, seen: `with it: rows in ${words(tables)}; sound: ${words(sound)}` },
    { ok: presentation.error !== null, seen: `adding a presentation: ${presentation.error?.code ?? 'WENT THROUGH'}` },
    ...writes,
    { ok: renewed.status >= 400, seen: `its renewal at the address for browser sessions: ${renewed.short}` },
    { ok: after.length === 0, seen: `after it has logged itself out: ${words(after)}` },
  ];
}

// ---- The run

const QUESTIONS: Question[] = [
  { letter: 'a', isStop: true, ask: askClients },
  { letter: 'b', isStop: true, ask: askCallback },
  { letter: 'c', isStop: false, ask: askCode },
  { letter: 'd', isStop: true, ask: askClaims },
  { letter: 'e', isStop: true, ask: askScope },
  { letter: 'f', isStop: true, ask: askRenewal },
  { letter: 'g', isStop: true, ask: askRows },
  { letter: 'h', isStop: true, ask: askPolicies },
  { letter: 'i', isStop: true, ask: askAccount },
  { letter: 'j', isStop: true, ask: askRevoke },
  { letter: 'k', isStop: false, ask: askSecond },
  { letter: 'l', isStop: false, ask: askCookie },
  { letter: 'm', isStop: true, ask: askFactor },
];

async function answerOf(question: Question, trial: Trial): Promise<Fact[]> {
  try {
    return await question.ask(trial);
  } catch (error) {
    return [{ ok: false, seen: `could not be asked: ${error instanceof Error ? error.message.split('\n').slice(0, 3).join(' ') : 'unknown'}` }];
  } finally {
    if (trial.canTryWithoutRules) sql(REMOVE_RULES);
  }
}

/** `--server`: the log-in is found from the 401 of the app, then the app is asked with the tokens. */
async function askApp(serverUrl: string, stamp: string): Promise<void> {
  if (!['localhost', '127.0.0.1'].includes(new URL(serverUrl).hostname)) throw new Error('The trial asks only an app on this computer.');
  const server = await discover(serverUrl);
  if (server.resource !== serverUrl) throw new Error('The 401 of the app names no log-in, or that of another address.');
  const claude = await knownClient('claude');
  if (process.argv.includes('--open')) return openConnect(server, serverUrl, claude);
  const [ann, ben] = [await makePerson('ann', stamp), await makePerson('ben', stamp)];
  const trial: Trial = { server, clients: { claude, codex: '' }, ann, ben, canTryWithoutRules: false };
  const checked = async (person: Person): Promise<CheckedPerson> => {
    const tokens = await finish(trial, await start(trial, person, 'claude', 'email', server.resource ?? undefined), server.resource ?? undefined);
    const { session } = (await person.browser.auth.getSession()).data;
    return { token: tokens.accessToken, renewalToken: tokens.refreshToken ?? '', browserToken: session?.access_token ?? '', browserRenewalToken: session?.refresh_token ?? '' };
  };
  const facts = await checkApp({
    serverUrl,
    projectUrl: TRIAL_PROJECT,
    publishableKey: publishableKey(),
    ann: await checked(ann),
    ben: await checked(ben),
    disconnectAnn: async () => {
      const { error } = await ann.browser.auth.oauth.revokeGrant({ clientId: claude });
      if (error) throw new Error(`Not disconnected: ${error.code ?? error.message}`);
    },
  });
  const cem = await checked(await makePerson('cem', stamp));
  const factor = await addFactor(account, cem.token);
  if (factor.kind === 'refused') facts.push({ ok: true, seen: `second factor refused: ${factor.reason}` });
  else facts.push(...(await checkFactorToken({ serverUrl, projectUrl: TRIAL_PROJECT, publishableKey: publishableKey() }, factor)));
  for (const { ok, seen } of facts) console.info(`${ok ? 'holds         ' : 'does not hold '} ${seen}`);
  if (facts.some(({ ok }) => !ok)) process.exitCode = 1;
}

/** A person of the way, whose part is played with supabase-js. */
function wayPerson(trial: Trial, person: Person): WayPerson {
  const keyOf = (app: WayApp): ClientKey => (app === NAMES.claude ? 'claude' : 'codex');
  const tokensOf = ({ accessToken, refreshToken }: Tokens) => ({ token: accessToken, renewalToken: refreshToken ?? '' });
  const resource = trial.server.resource ?? undefined;
  return {
    connect: async (app) => {
      const started = await start(trial, person, keyOf(app), 'email', resource);
      return { ...tokensOf(await finish(trial, started, resource)), wasAsked: started.wasAsked };
    },
    renew: async (app, { renewalToken }) =>
      tokensOf(await renew({ server: trial.server, clientId: trial.clients[keyOf(app)], refreshToken: renewalToken })),
    disconnect: async (app) => {
      const { error } = await person.browser.auth.oauth.revokeGrant({ clientId: trial.clients[keyOf(app)] });
      if (error) throw new Error(`Not disconnected: ${error.code ?? error.message}`);
    },
  };
}

/** `--way`: the whole way, line by line. */
async function walk(stamp: string): Promise<void> {
  const server = await discover(MCP_SERVER);
  if (server.resource !== MCP_SERVER) throw new Error('The 401 of the app names no log-in, or that of another address.');
  const clients = { claude: await knownClient('claude'), codex: await knownClient('codex') };
  const trial: Trial = { server, clients, ann: await makePerson('ann', stamp), ben: await makePerson('ben', stamp), canTryWithoutRules: false };
  await checkWay({ serverUrl: MCP_SERVER, ann: wayPerson(trial, trial.ann), ben: wayPerson(trial, trial.ben) }, ({ ok, seen }) => {
    console.info(`${ok ? 'holds         ' : 'does not hold '} ${seen}`);
    if (!ok) process.exitCode = 1;
  });
}

async function main(): Promise<void> {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== TRIAL_PROJECT) {
    throw new Error(`The trial runs only against ${TRIAL_PROJECT} (NEXT_PUBLIC_SUPABASE_URL).`);
  }
  const stamp = randomBytes(4).toString('hex');
  if (process.argv.includes('--way')) return walk(stamp);
  const at = process.argv.indexOf('--server');
  if (at !== -1 || process.argv.includes('--open')) return askApp((at === -1 ? undefined : process.argv[at + 1]) ?? MCP_SERVER, stamp);
  const canTryWithoutRules = sql(`select to_regprocedure('public.is_app_request()') is null`) === 't';
  if (canTryWithoutRules) sql(REMOVE_RULES);
  const trial: Trial = {
    server: await discover(TRIAL_PROJECT),
    clients: await enterClients(),
    ann: await makePerson('ann', stamp),
    ben: await makePerson('ben', stamp),
    canTryWithoutRules,
  };
  await addContent(trial.ann);

  let hasStopped = false;
  for (const question of QUESTIONS) {
    const facts = await answerOf(question, trial);
    const holds = facts.every((fact) => fact.ok !== false);
    hasStopped ||= question.isStop && !holds;
    const verdict = holds ? 'holds' : `does not hold${question.isStop ? ' (stop)' : ''}`;
    console.info(`${question.letter}  ${verdict}  ${facts.map((fact) => `${fact.ok === false ? '[NO] ' : ''}${fact.seen}`).join('; ')}`);
  }
  if (hasStopped) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'The trial failed.');
  process.exitCode = 1;
});
