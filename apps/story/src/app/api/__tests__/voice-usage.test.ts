import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceRunOf } from '@/lib/server/voice-run';
import { base64Of, speechReply, tone24k, wavOf } from '@/lib/server/speak/__tests__/sound24k';
import { encodeSamples, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { generateVoiceOf, VOICE_ROUTES } from './paid-routes';

/** Every route of the voice, with the real meter: only the account, the database, the service and the files are fakes. */

const mocks = vi.hoisted(() => ({ access: vi.fn(), createBillingClient: vi.fn(), count: vi.fn(), fetch: vi.fn(), savedWords: vi.fn(), writeScript: vi.fn(), sound: vi.fn(), scenes: vi.fn() }));
/** A query that any step can follow. It finds the story, no earlier run, and nobody who stops the run. */
const query = vi.hoisted(() => (table: string) => {
  const answer = { data: table === 'stories' ? { id: 'row' } : null, error: null };
  // A write of a voice run gives its row back, as long as the run may save.
  const rows = table === 'story_voice_runs' ? [{ stop_requested: false }] : [];
  const steps: unknown = new Proxy({}, {
    get: (_target, step) => {
      if (step === 'then') return (resolve: (value: unknown) => void) => resolve({ data: rows, error: null });
      return step === 'maybeSingle' ? async () => answer : () => steps;
    },
  });
  return steps;
});
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), after: vi.fn() }));
vi.mock('@emk/auth/server/create-auth-server-client', () => ({
  createAuthServerClient: () => ({ from: query, rpc: mocks.access, auth: { getUser: async () => ({ data: { user: { id: 'person' } }, error: null }), getSession: async () => ({ data: { session: { access_token: (await import('../../../lib/auth/__tests__/tokens')).browserToken() } } }) } }),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createBillingClient }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }), headers: async () => new Headers() }));
vi.mock('@/lib/server/scripts-store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/scripts-store')>()),
  readVoiceSound: mocks.sound,
  readVoiceOrigin: async () => ({ source: 'generated' }),
  readVoiceLines: async () => [],
  writeScript: mocks.writeScript,
  writeVoiceRecord: vi.fn(),
  replaceVoiceSound: async () => true,
}));
vi.mock('@/lib/server/story-voices', () => ({
  readVoice: async () => ({ recordings: [], recordingsMade: 0, scenes: {} }),
  changeVoice: async () => ({ kind: 'ok', value: { recordingsMade: 0 } }),
  addRecording: async () => ({ kind: 'ok', value: { recordingId: 'r1' } }),
  readRecordingWords: mocks.savedWords,
  readRecordingSound: mocks.sound,
  saveRecordingWords: async () => true,
}));
vi.mock('@/lib/server/storyboards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/storyboards')>()),
  readStoryboard: async () => ({ scenes: mocks.scenes() }),
}));

const sceneOf = (id: string) => ({ id, title: 'Light', shows: '', speech: 'The lantern hangs outside.' });
const GENERATE = 'storyboards/[id]/voice/generate';
const ONE_REQUEST = VOICE_ROUTES.filter(([name]) => name !== GENERATE);
const routeOf = (name: string) => VOICE_ROUTES.find(([route]) => route === name)?.[1] ?? expect.unreachable();
const [, , [, makeVoice]] = VOICE_ROUTES;

const PLACE = { workspace_id: '3f0c2f0e-7a3b-4c57-9d0e-0a4b7a1c5d11', tenant_id: '8b1f6f52-2c4d-4e0a-8a51-6d9c1f3e7b22' };
const opensWorkspaceAs = (role: string) =>
  mocks.access.mockResolvedValue({ data: [{ ...PLACE, workspace_role: role, organization_role: null }], error: null, status: 200 });
const reservation = (isReserved: boolean, creditsLeft: number) => ({ data: [{ is_reserved: isReserved, credits_left: creditsLeft }], error: null });
const WORDS = { steps: [{ content: [{ annotations: [{ type: 'word_info', text: 'The', end_offset: '0.4s' }] }] }] };
const finishedRun = () => vi.waitFor(() => expect(voiceRunOf('parcel-1a2b3c')?.status).toBe('done'));

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', 'on');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'public-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'server-key');
  vi.stubEnv('GEMINI_API_KEY', 'invented-key');
  vi.stubGlobal('fetch', mocks.fetch);
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.createBillingClient.mockReturnValue({ rpc: mocks.count });
  mocks.scenes.mockReturnValue([sceneOf('scene-a')]);
  mocks.savedWords.mockResolvedValue(null);
  mocks.sound.mockResolvedValue(new Uint8Array(encodeSamples(new Int16Array(3 * VOICE_SAMPLE_RATE).fill(7))));
  mocks.count.mockImplementation(async (name: string) => (name === 'reserve_usage' ? reservation(true, 1000) : { data: 1000, error: null }));
  mocks.fetch.mockImplementation(async (_url: string, { body }: { body: string }) =>
    Response.json(body.includes('transcribe') ? WORDS : speechReply(base64Of(wavOf(tone24k(3), 24_000)))),
  );
  opensWorkspaceAs('admin');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(ONE_REQUEST)('POST /api/%s', (_name, send) => {
  it('answers 402 at the limit, and asks no service', async () => {
    mocks.count.mockResolvedValue(reservation(false, 0));
    const response = await send();
    expect([response.status, await response.json()]).toEqual([402, { error: expect.stringMatching(/^This can take up to \d+ credits?, and you have 0 left\./), kind: 'limit' }]);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});

describe.each(VOICE_ROUTES)('POST /api/%s', (_name, send) => {
  it('answers 503 when the credits cannot be checked, and changes nothing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    const response = await send();
    expect([response.status, await response.json()]).toEqual([503, expect.objectContaining({ kind: 'not-checked' })]);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.writeScript).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('answers 403 to a guest', async () => {
    opensWorkspaceAs('guest');
    expect((await send()).status).toBe(403);
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('counts nothing on a dev server without the log-in', async () => {
    vi.stubEnv('STORY_REQUIRE_LOGIN', '');
    await send();
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    expect(mocks.createBillingClient).not.toHaveBeenCalled();
  });
});

describe('the credits of a voice', () => {
  it('keeps the script when the credits do not fit', async () => {
    mocks.count.mockResolvedValue(reservation(false, 5));
    expect((await routeOf('speak')()).status).toBe(402);
    expect(mocks.writeScript).toHaveBeenCalledTimes(1);
  });

  it('takes nothing for words that are saved', async () => {
    mocks.savedWords.mockResolvedValue({ service: 'svc', transcript: { words: [], durationSeconds: 1 } });
    expect((await routeOf('storyboards/[id]/voice/recordings/[recordingId]/transcribe')()).status).toBe(200);
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('counts the voice and the words of a scene, after the route has answered', async () => {
    await finishedRun();
    expect((await makeVoice()).status).toBe(202);
    await finishedRun();
    expect(voiceRunOf('parcel-1a2b3c')).toMatchObject({ done: ['scene-a'], message: null });
    const booked = mocks.count.mock.calls.filter(([name]) => name === 'settle_usage').map(([, args]) => args);
    expect(booked).toMatchObject([
      { p_credits: 2, p_cost_micros: 1350, p_details: { model: 'gemini-3.8-flash-tts' } },
      { p_credits: 1, p_cost_micros: 160, p_details: { model: 'gemini-transcribe-1' } },
    ]);
  });

  it('counts the words twice when the first answer cannot be used', async () => {
    const answer = mocks.fetch.getMockImplementation();
    let isRefused = false;
    mocks.fetch.mockImplementation(async (url: string, init: { body: string }) => {
      if (isRefused || !init.body.includes('transcribe')) return answer?.(url, init);
      isRefused = true;
      return new Response('no JSON');
    });
    expect((await makeVoice()).status).toBe(202);
    await finishedRun();
    expect(voiceRunOf('parcel-1a2b3c')).toMatchObject({ done: ['scene-a'] });
    const booked = mocks.count.mock.calls.filter(([name]) => name === 'settle_usage').map(([, args]) => args.p_details.model);
    expect(booked).toEqual(['gemini-3.8-flash-tts', 'gemini-transcribe-1', 'gemini-transcribe-1']);
  });

  it('counts the voice of each scene when the service speaks for too long', async () => {
    const ids = ['scene-a', 'scene-b', 'scene-c', 'scene-d', 'scene-e'];
    mocks.scenes.mockReturnValue(ids.map(sceneOf));
    const data = base64Of(wavOf(new Int16Array(301 * 24_000), 24_000));
    mocks.fetch.mockImplementation(async () => Response.json(speechReply(data)));
    expect((await generateVoiceOf(ids)).status).toBe(202);
    await vi.waitFor(() => expect(voiceRunOf('parcel-1a2b3c')?.status).toBe('done'), { timeout: 20_000 });
    expect(voiceRunOf('parcel-1a2b3c')?.failed).toHaveLength(5);
    const booked = mocks.count.mock.calls.filter(([name]) => name === 'settle_usage').map(([, args]) => [args.p_credits, args.p_cost_micros]);
    // Each scene is asked for once more.
    expect(booked).toEqual([...ids, ...ids].map(() => [136, 135_450]));
  }, 30_000);

  it('ends the run at the limit with the sentence', async () => {
    mocks.count.mockResolvedValue(reservation(false, 5));
    expect((await makeVoice()).status).toBe(202);
    await finishedRun();
    expect(voiceRunOf('parcel-1a2b3c')).toMatchObject({ done: [], failed: [], message: expect.stringMatching(/^This can take up to 135 credits, and you have 5 left\./) });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
