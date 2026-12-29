import { DRAFT_SCENES, KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, readKeyFramesAnswer } from '@visual-flow/story-core';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET as getStoredVersion } from '@/app/api/storyboards/[id]/versions/[versionId]/route';
import type { VersionRead } from '@/lib/server/storyboards';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';
import { HALL_ANSWER, NO_HINT_ANSWER, PARCEL_ANSWER } from './parcel-story';

/** The whole way of the pictures through the tools (P2): by the harness's own model, then by our server's. */

const mocks = vi.hoisted(() => ({ createChat: vi.fn(), chat: vi.fn(), after: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));
/** Outside of a request of Next.js the real one throws. */
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), after: mocks.after }));

const { parcel } = KEY_FRAMES_FIXTURES;
const { segments: SIX, answer: WHOLE } = KEY_FRAMES_SCENES_FIXTURE;
const wordsOf = (segments: readonly { text: string }[], first: number, last: number): string =>
  segments
    .slice(first - 1, last)
    .map(({ text }) => text)
    .join(' ');

type Fields = Record<string, unknown>;

/** The key frames of the hall as a draft has them: nothing crosses on the way. */
const draftFrames = DRAFT_SCENES.changes.snapshots as Fields[];
const snapshots = (WHOLE.snapshots as Fields[]).map((frame) => ({ ...frame, contents: draftFrames.find(({ id }) => id === frame.id)?.contents ?? frame.contents }));
/** All three scenes as an animated draft, without faults. */
const DRAFT_ANSWER = JSON.stringify(readKeyFramesAnswer({ ...WHOLE, snapshots }).v3);
const KEY_FRAMES = { mode: 'key-frames' };
/** The whole way takes over a second alone, and several beside the other suites. */
const WAY_MS = 20_000;

useTempStudio();

let mcp: McpTestClient;
beforeEach(async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  vi.stubEnv('STORY_MODEL_PROVIDER', 'openai');
  mocks.chat.mockReset();
  mocks.after.mockReset();
  mocks.createChat.mockReset().mockReturnValue({ chat: mocks.chat, usage: { calls: 1, inputTokens: 1000, outputTokens: 1000, cachedInputTokens: 0 } });
  mcp = await connectMcp();
});
afterEach(() => mcp.close());

const dataOf = async (name: string, args: Fields): Promise<Fields> => {
  const answer = await mcp.call(name, args);
  if (answer.isError) throw new Error(`${name}: ${answer.text}`);
  return answer.data;
};

/** Reads the request to its last part, as a harness is told to. */
async function readRequest(fields: Fields): Promise<void> {
  for (let part = 1; ; part += 1) {
    const { isError, text } = await mcp.call('get_own_model_request', { ...fields, part });
    if (isError) throw new Error(text);
    if (text.endsWith('This was the last part. Now write the answer.')) return;
  }
}

/** The version as the review page loads it. */
async function studioVersion(id: string, versionId: string): Promise<VersionRead> {
  const response = await getStoredVersion(new NextRequest(`http://localhost:3001/api/storyboards/${id}/versions/${versionId}`), { params: Promise.resolve({ id, versionId }) });
  expect(response.status).toBe(200);
  return (await response.json()) as VersionRead;
}

it('makes key frames, one more scene and an animated draft that the studio reads', async () => {
  const created = await dataOf('create_storyboard', {
    name: 'Parcel',
    scenes: parcel.scenes.map(({ title, description, first, last }) => ({ title, shows: description, speech: wordsOf(parcel.segments, first, last) })),
  });
  const storyboardId = created.storyboardId as string;
  const story = { storyboardId };

  // Key frames by the harness's own model, with one correction.
  await readRequest({ ...story, ...KEY_FRAMES });
  const own = { ...story, ...KEY_FRAMES, model: 'Test model' };
  expect(await dataOf('submit_own_model_answer', { ...own, answer: NO_HINT_ANSWER })).toMatchObject({ state: 'correct it', answer: 1, faults: 1 });
  expect(await dataOf('submit_own_model_answer', { ...own, answer: PARCEL_ANSWER })).toMatchObject({ state: 'done', versionId: 'v1', answers: 2, faultsLeft: 0 });
  const first = await dataOf('get_version', story);
  expect(first).toMatchObject({ versionId: 'v1', isCurrent: true, holds: 'key frames', model: 'test-model (agent)' });
  expect((first.scenes as Array<{ scriptSceneId: string }>).map(({ scriptSceneId }) => scriptSceneId)).toEqual((created.scenes as Array<{ id: string }>).map(({ id }) => id));

  // One more scene, made alone.
  const hall = { title: 'At the sorting hall', speech: wordsOf(SIX, 3, 4) };
  const added = await dataOf('add_scenes', { ...story, scenes: [hall], position: 2 });
  const [hallId] = added.added as string[];
  const chosen = { sceneIds: [hallId] };
  await readRequest({ ...story, ...KEY_FRAMES, ...chosen });
  expect(await dataOf('submit_own_model_answer', { ...own, ...chosen, answer: HALL_ANSWER })).toMatchObject({ state: 'done', versionId: 'v2', faultsLeft: 0 });
  const read = await dataOf('get_storyboard', story);
  expect((read.scenes as Array<{ state: string }>).map(({ state }) => state)).toEqual(['needs review', 'needs review', 'needs review']);
  expect(mocks.createChat).not.toHaveBeenCalled();

  // An animated draft by our server's model.
  expect((await dataOf('estimate_generation', story)).estimates).toHaveProperty('animated');
  expect(mocks.createChat).not.toHaveBeenCalled();
  mocks.chat.mockResolvedValue(DRAFT_ANSWER);
  const { runId } = await dataOf('start_generation', { ...story, mode: 'animated' });
  expect(mocks.after.mock.calls).toEqual([[expect.any(Promise)]]);
  expect(await dataOf('get_generation', { ...story, runId })).toMatchObject({ state: 'done', versionId: 'v3', faultsLeft: 0, link: `http://localhost:3001/create?id=${storyboardId}&step=4` });
  expect(await dataOf('get_version', story)).toMatchObject({ versionId: 'v3', isCurrent: true, holds: 'animated draft' });

  const { versions } = await dataOf('get_storyboard', story);
  expect(versions).toMatchObject({ total: 3 });
  const kept = await Promise.all(['v1', 'v2', 'v3'].map((versionId) => studioVersion(storyboardId, versionId)));
  expect(kept.map(({ version }) => version)).toMatchObject([
    { id: 'v1', mode: 'storyboard', input: { made: 'agent' } },
    { id: 'v2', mode: 'scenes', basedOn: 'v1' },
    { id: 'v3', mode: 'animated', input: { made: 'model' } },
  ]);
  kept.forEach(({ project }) => expect(project).not.toBeNull());
}, WAY_MS);
