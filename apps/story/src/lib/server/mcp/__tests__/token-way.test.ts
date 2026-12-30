import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANN, appToken, browserToken, PROJECT_URL } from '@/lib/auth/__tests__/tokens';
import { POST } from '@/app/api/mcp/route';
import { makeParcelStory } from './parcel-story';
import { connectMcp, useTempStudio } from './mcp-client';

/** The way of a token from the header to the database, with the Supabase project played by `answer`. */

const site = vi.hoisted(() => ({ cookies: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: site.cookies, headers: async () => new Headers() }));

const BEN = { id: '9a1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22', email: 'ben@example.test' };
const PEOPLE = [ANN, BEN];

useTempStudio();

let document: { id: string };
/** Path and person of each request to the project. */
let asked: string[];
/** What other tables hold. */
let rows: Record<string, unknown[]>;

/** The person whose token a request to the project carries. */
function personOf(init?: RequestInit): (typeof PEOPLE)[number] | undefined {
  const token = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '') ?? '';
  const payload = token.split('.')[1];
  if (payload === undefined) return undefined;
  const { sub } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub: string };
  return PEOPLE.find(({ id }) => id === sub);
}

/** The project: each person has a workspace with the id of the person, and only Ann has a story. */
const answer: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const person = personOf(init);
  asked.push(`${url.pathname} ${person?.email}`);
  if (person === undefined) return Response.json({ code: 'no_authorization' }, { status: 401 });
  if (url.pathname === '/auth/v1/user') return Response.json(person);
  if (url.pathname === '/rest/v1/rpc/ensure_personal_access') return Response.json([{ workspace_id: person.id, tenant_id: person.id, workspace_role: 'admin', organization_role: 'owner' }]);
  if (url.pathname === '/rest/v1/stories') {
    const isAnn = person === ANN && url.searchParams.get('workspace_id') === `eq.${ANN.id}`;
    return Response.json(isAnn ? [{ id: document.id, document, revision: 1 }] : []);
  }
  return Response.json(rows[url.pathname.replace('/rest/v1/', '')] ?? []);
};

beforeEach(async () => {
  // Written as a file, before the lock is on.
  document = await makeParcelStory();
  asked = [];
  rows = {};
  vi.stubEnv('STORY_REQUIRE_LOGIN', 'on');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', PROJECT_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  site.cookies.mockReset().mockRejectedValue(new Error('No cookie may be read here.'));
  vi.stubGlobal('fetch', answer);
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(site.cookies).not.toHaveBeenCalled();
});

const connect = (userId: string, seconds?: number) => connectMcp({ authorization: `Bearer ${appToken(userId, seconds)}` });

describe('a client with the token of an app', () => {
  it('works on the storyboards of its person', async () => {
    const ann = await connect(ANN.id);
    expect((await ann.call('list_storyboards')).data).toMatchObject({ total: 1, storyboards: [{ id: document.id, name: 'Parcel' }] });
    await ann.close();
    expect(new Set(asked)).toEqual(new Set([`/auth/v1/user ${ANN.email}`, `/rest/v1/rpc/ensure_personal_access ${ANN.email}`, `/rest/v1/stories ${ANN.email}`]));
  });

  it('sees nothing of another person, also when both ask at the same time', async () => {
    const [ann, ben] = await Promise.all([connect(ANN.id), connect(BEN.id)]);
    const answers = await Promise.all([ann.call('list_storyboards'), ben.call('list_storyboards'), ann.call('list_storyboards'), ben.call('get_storyboard', { storyboardId: document.id })]);
    expect(answers.slice(0, 3).map(({ data }) => data.total)).toEqual([1, 0, 1]);
    expect(answers[3]).toMatchObject({ isError: true, text: 'No such storyboard.' });
    await Promise.all([ann.close(), ben.close()]);
  });

  it('knows no run of a storyboard that its person cannot open', async () => {
    const run = { id: 'run-0123456789ab', storyboardId: document.id, editionId: 'e1', mode: 'key-frames', startedAt: 1, seenAt: 1, answers: [], outcome: { kind: 'failed', error: 'No answer.', costUsd: null } };
    rows = { story_generation_runs: [{ state: run, updated_at: new Date().toISOString() }] };
    const [ann, ben] = await Promise.all([connect(ANN.id), connect(BEN.id)]);
    const ask = { storyboardId: document.id, runId: run.id };
    expect((await ann.call('get_generation', ask)).data).toMatchObject({ state: 'failed', error: 'No answer.' });
    asked = [];
    expect(await ben.call('get_generation', ask)).toMatchObject({ isError: true, text: expect.stringMatching(/^No such run\./) });
    expect(asked.some((line) => line.startsWith('/rest/v1/story_generation_runs'))).toBe(false);
    await Promise.all([ann.close(), ben.close()]);
  });

  it('has all tools with 5 minutes left, and only a run is refused, in words', async () => {
    const ann = await connect(ANN.id, 300);
    expect((await ann.client.listTools()).tools.map(({ name }) => name)).toContain('start_generation');
    expect((await ann.call('list_storyboards')).data).toMatchObject({ total: 1 });
    asked = [];
    const refused = await ann.call('start_generation', { storyboardId: document.id, mode: 'key-frames' });
    expect(refused).toMatchObject({ isError: true, text: expect.stringContaining('No run was started and no credits were used') });
    expect(asked.some((line) => line.startsWith('/rest/v1/story_generation_runs'))).toBe(false);
    await ann.close();
  });

  it('is the same person in the run that is called in process', async () => {
    const ann = await connect(ANN.id);
    asked = [];
    const request = await ann.call('get_own_model_request', { storyboardId: document.id, mode: 'key-frames' });
    expect(request).toMatchObject({ isError: false });
    expect(request.text).toContain('Part 1 of');
    // The tool and the route `/api/storyboard-agent` each open the workspace.
    expect(asked.filter((line) => line.startsWith('/rest/v1/rpc/ensure_personal_access')).length).toBeGreaterThan(1);
    expect(asked.every((line) => line.endsWith(ANN.email))).toBe(true);
    await ann.close();
  });
});

it.each([
  ['no token', undefined],
  ['the token of a browser session', browserToken()],
  ['a token that has ended', appToken(ANN.id, -1)],
])('refuses %s before a tool runs', async (_, token) => {
  const headers = { 'content-type': 'application/json', ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) };
  expect((await POST(new Request('http://localhost:3001/api/mcp', { method: 'POST', headers, body: '{}' }))).status).toBe(401);
  expect(asked).toEqual([]);
});
