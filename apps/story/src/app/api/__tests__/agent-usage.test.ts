import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inventedProject } from '@/lib/__tests__/invented-project';
import { EMPTY_GOAL } from '@/lib/guide-presets';
import { POST as freeAgent } from '../free-agent/route';
import { POST as judge } from '../judge/route';
import { POST as mixedAgent } from '../mixed-agent/route';
import { POST as outlineAgent } from '../outline-agent/route';
import { POST as reviseAgent } from '../revise-agent/route';
import { POST as sceneProposal } from '../scene-proposal/route';
import { POST as specAgent } from '../spec-agent/route';
import { POST as storyAgent } from '../story-agent/route';
import { POST as storyboardAgent } from '../storyboard-agent/route';
import { POST as v3Agent } from '../v3-agent/route';

/** Every route that asks a model, with the real meter: only the account, the database and the provider are fakes. */

const mocks = vi.hoisted(() => ({ access: vi.fn(), createBillingClient: vi.fn(), count: vi.fn(), askProvider: vi.fn() }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({
  createAuthServerClient: () => ({ rpc: mocks.access, auth: { getUser: async () => ({ data: { user: { id: 'person' } } }) } }),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createBillingClient }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }), headers: async () => new Headers() }));
vi.mock('openai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('openai')>();
  class FakeOpenAI {
    chat = { completions: { create: mocks.askProvider } };
    responses = { create: mocks.askProvider };
  }
  return { default: Object.assign(FakeOpenAI, actual.default) };
});

vi.mock('@/lib/server/storyboards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/storyboards')>()),
  readVersion: async () => ({ version: {}, answer: null, project: inventedProject(), prompt: null }),
}));

const SEGMENTS = ['The lantern hangs outside.', 'It shines at night.'];
const SPEC = `# Lantern

## Light
### Key snapshot: lantern
- layout: center
- items: Lantern (lamp)
- say:
  - ${SEGMENTS[0]}
  + ${SEGMENTS[1]}
`;
const sentences = SEGMENTS.map((text) => ({ text, pauseSeconds: 0, startsRecording: false }));
type Route = (request: NextRequest) => Promise<Response>;
type Body = Record<string, unknown>;
/** The judge takes the names of the provider and the model by themselves. */
const JUDGE_BODY = { storyboardId: 'parcel-1a2b3c', versionId: 'v1', images: [{ label: 'key 1', pngBase64: 'AAAA' }] };
const ROUTES: [string, Route, Body][] = [
  ['free-agent', freeAgent, { words: SEGMENTS.join('\n') }],
  ['judge', judge, JUDGE_BODY],
  ['mixed-agent', mixedAgent, { segments: SEGMENTS }],
  ['mixed-agent (question)', mixedAgent, { segments: SEGMENTS, ask: { question: 'Why?', previous: '{"scenes":[]}' } }],
  ['outline-agent', outlineAgent, { brief: 'How a lantern works.' }],
  ['revise-agent', reviseAgent, { spec: SPEC, notes: [{ scene: 1, snapshot: 1, note: 'Larger' }] }],
  ['scene-proposal', sceneProposal, { sentences, goal: EMPTY_GOAL, maxScenes: 12 }],
  ['spec-agent', specAgent, { brief: 'How a lantern works.' }],
  ['story-agent', storyAgent, { intent: 'How a lantern works.' }],
  ['storyboard-agent', storyboardAgent, { mode: 'key-frames', segments: SEGMENTS }],
  ['v3-agent', v3Agent, { segments: SEGMENTS }],
];

const PLACE = { workspace_id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11', tenant_id: '8b1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22' };
const askRoute = (route: Route, body: Body, model = 'gpt-6-luna') => {
  const chosen = body === JUDGE_BODY ? { provider: 'openai', model } : { model: { provider: 'openai', model } };
  return route(new NextRequest('http://localhost/api/agent', { method: 'POST', body: JSON.stringify({ ...body, ...chosen }) }));
};
const opensWorkspaceAs = (role: string) =>
  mocks.access.mockResolvedValue({ data: [{ ...PLACE, workspace_role: role, organization_role: null }], error: null, status: 200 });
const countedCalls = () => mocks.count.mock.calls.map(([name]) => name);

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', 'on');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'server-key');
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.createBillingClient.mockReturnValue({ rpc: mocks.count });
  opensWorkspaceAs('admin');
});
afterEach(() => vi.unstubAllEnvs());

describe.each(ROUTES)('POST /api/%s', (_name, route, body) => {
  it('answers 402 at the limit, and asks no model', async () => {
    mocks.count.mockResolvedValue({ data: [{ is_reserved: false, credits_left: 5 }], error: null });
    const response = await askRoute(route, body);
    expect(response.status).toBe(402);
    expect(await response.json()).toEqual({ error: expect.stringMatching(/^This can take up to \d+ credits, and you have 5 left\./), kind: 'limit' });
    expect(countedCalls()).toEqual(['reserve_usage']);
    expect(mocks.askProvider).not.toHaveBeenCalled();
  });

  it('answers 503 when the credits cannot be checked, and asks no model', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.count.mockResolvedValue({ data: null, error: { code: '55000' } });
    const response = await askRoute(route, body);
    expect([response.status, await response.json()]).toEqual([503, expect.objectContaining({ kind: 'not-checked' })]);
    expect(countedCalls()).toEqual(['reserve_usage']);
    expect(mocks.askProvider).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('answers 400 for a model without a known price, and asks no model', async () => {
    const response = await askRoute(route, body, 'new-one');
    expect([response.status, await response.json()]).toEqual([400, expect.objectContaining({ kind: 'no-price' })]);
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.askProvider).not.toHaveBeenCalled();
  });

  it('answers 403 to a guest', async () => {
    opensWorkspaceAs('guest');
    const response = await askRoute(route, body);
    expect([response.status, await response.json()]).toEqual([403, { error: 'Guests cannot make anything here.' }]);
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.askProvider).not.toHaveBeenCalled();
  });

  it('counts nothing on a dev server without the log-in, and makes no client', async () => {
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    mocks.askProvider.mockResolvedValue({ output_text: '{}', choices: [{ message: { content: '{}', refusal: null } }], usage: { prompt_tokens: 10, completion_tokens: 10 } });
    await askRoute(route, body);
    expect(mocks.askProvider).toHaveBeenCalled();
    expect(mocks.createBillingClient).not.toHaveBeenCalled();
    expect(mocks.access).not.toHaveBeenCalled();
  });
});
