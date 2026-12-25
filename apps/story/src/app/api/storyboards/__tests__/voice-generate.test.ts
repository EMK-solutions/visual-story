import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardScene } from '@/lib/storyboard-doc';
import type { VoiceRunState } from '@/lib/voice-run';

const runs = vi.hoisted(() => ({ startVoiceRun: vi.fn(), stopVoiceRun: vi.fn(), voiceRunOf: vi.fn() }));
vi.mock('@/lib/server/voice-run', () => runs);

import * as voices from '@/lib/server/story-voices';
import { createStoryboard, updateStoryboard } from '@/lib/server/storyboards';
import { FREE_METER } from '@/lib/server/usage/usage-meter';
import { withSceneChanges } from '@/lib/story-voice';
import { VOICE_SAMPLE_RATE, encodeSamples } from '@/lib/wav';
import { DELETE, GET, POST } from '../[id]/voice/generate/route';

const RUN: VoiceRunState = { startedAt: 1, total: 2, done: [], failed: [], status: 'running', isWaiting: false, message: null };
const scene = (id: string, title: string, speech: string): StoryboardScene => ({ id, title, shows: '', speech });
const SCENES = [scene('scene-a', 'Why  now\n', 'We open.'), scene('scene-b', ' ', 'We grow.'), scene('scene-c', 'Empty', ' \n—'), scene('scene-d', 'x'.repeat(200), 'We end.')];

let tmp = '';
let id = '';
const of = (storyboardId: string) => ({ params: Promise.resolve({ id: storyboardId }) });
const request = (method: string, body?: unknown) =>
  new NextRequest('http://localhost/api/storyboards/x/voice/generate', { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
const post = (body: unknown, storyboardId = id) => POST(request('POST', body), of(storyboardId));
const ask = (...sceneIds: string[]) => ({ voice: 'Charon', sceneIds, recordingsMade: 0 });
const get = (storyboardId = id) => GET(request('GET'), of(storyboardId));
const stop = (storyboardId = id) => DELETE(request('DELETE'), of(storyboardId));
const errorOf = async (response: Response): Promise<string> => ((await response.json()) as { error: string }).error;

async function giveOwnVoice(sceneId: string): Promise<void> {
  const sound = new Uint8Array(encodeSamples(new Int16Array(VOICE_SAMPLE_RATE).fill(7)));
  await voices.addRecording(id, { source: 'microphone', name: 'Take' }, sound);
  await voices.changeVoice(id, (voice) => withSceneChanges(voice, { [sceneId]: { own: [{ recordingId: 'r1', fromSeconds: 0, toSeconds: 1 }] } }));
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'voice-generate-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.stubEnv('NODE_ENV', 'development');
  runs.startVoiceRun.mockReturnValue(RUN);
  runs.voiceRunOf.mockReturnValue(null);
  runs.stopVoiceRun.mockReturnValue(null);
  id = (await createStoryboard('Story')).id;
  await updateStoryboard(id, { name: 'Story', settings: DEFAULT_STORYBOARD_SETTINGS, scenes: SCENES, notes: [], approvals: [] });
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  // Not rmSync: a read that a failed answer did not wait for closes its file only when others have a turn.
  await rm(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

describe('/api/storyboards/[id]/voice/generate', () => {
  it('needs an account outside development, answers 400 for a bad id, and starts nothing', async () => {
    for (const send of [() => post(ask('scene-a'), '../x'), () => get('../x'), () => stop('../x')]) expect((await send()).status).toBe(400);
    vi.stubEnv('NODE_ENV', 'production');
    for (const send of [() => post(ask('scene-a')), () => get(), () => stop()]) expect((await send()).status).toBe(401);
    for (const asked of Object.values(runs)) expect(asked).not.toHaveBeenCalled();
  });

  it.each([
    ['no JSON', '{'],
    ['an unknown voice', { ...ask('scene-a'), voice: 'Nobody' }],
    ['no scenes', ask()],
    ['one scene twice', ask('scene-a', 'scene-a')],
    ['a bad scene id', ask('../a')],
    ['no count of recordings', { voice: 'Charon', sceneIds: ['scene-a'] }],
    ['another field', { ...ask('scene-a'), text: 'Hello' }],
  ])('answers 400 for %s', async (_what, body) => {
    expect((await post(body)).status).toBe(400);
    expect(runs.startVoiceRun).not.toHaveBeenCalled();
  });

  it('answers 404 without the storyboard', async () => {
    const response = await post(ask('scene-a'), 'nobody-made-abcdef');
    expect(response.status).toBe(404);
    expect(await errorOf(response)).toBe('No such storyboard.');
  });

  it('starts with the words from the disk, in the order of the script', async () => {
    const response = await post(ask('scene-d', 'scene-b', 'scene-a'));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ run: RUN });
    expect(runs.startVoiceRun).toHaveBeenCalledWith(
      id,
      [
        { id: 'scene-a', name: 'Why now', speech: 'We open.' },
        { id: 'scene-b', name: 'Scene 2', speech: 'We grow.' },
        { id: 'scene-d', name: 'x'.repeat(200), speech: 'We end.' },
      ],
      'Charon',
      FREE_METER,
    );
  });

  it('leaves out unknown scenes, scenes without words and scenes with an own voice', async () => {
    await giveOwnVoice('scene-a');
    expect((await post({ ...ask('scene-a', 'scene-b', 'scene-c', 'scene-z'), recordingsMade: 1 })).status).toBe(202);
    expect(runs.startVoiceRun).toHaveBeenCalledWith(id, [{ id: 'scene-b', name: 'Scene 2', speech: 'We grow.' }], 'Charon', FREE_METER);
    runs.startVoiceRun.mockClear();
    const response = await post({ ...ask('scene-a', 'scene-c', 'scene-z'), recordingsMade: 1 });
    expect(response.status).toBe(400);
    expect(await errorOf(response)).toBe('None of these scenes needs a generated voice.');
    expect(runs.startVoiceRun).not.toHaveBeenCalled();
  });

  it('answers 409 to a page that knows an older voice, and starts nothing', async () => {
    await giveOwnVoice('scene-a');
    const response = await post(ask('scene-b'));
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toBe('The voice was changed elsewhere. Check it here and try again.');
    expect(runs.startVoiceRun).not.toHaveBeenCalled();
    runs.voiceRunOf.mockReturnValue(RUN);
    expect(await errorOf(await post(ask('scene-b')))).toBe('A voice is being made already.');
  });

  it('answers 409 while one is made', async () => {
    runs.startVoiceRun.mockReturnValue(null);
    const response = await post(ask('scene-a'));
    expect(response.status).toBe(409);
    expect(await errorOf(response)).toBe('A voice is being made already.');
  });

  it('says how far the run is, and stops it', async () => {
    expect(await (await get()).json()).toEqual({ run: null });
    expect(await (await stop()).json()).toEqual({ run: null });
    runs.voiceRunOf.mockReturnValue(RUN);
    runs.stopVoiceRun.mockReturnValue({ ...RUN, status: 'stopping' });
    expect(await (await get()).json()).toEqual({ run: RUN });
    expect(await (await stop()).json()).toEqual({ run: { ...RUN, status: 'stopping' } });
    expect(runs.stopVoiceRun).toHaveBeenCalledWith(id);
  });

  it('answers 500 without a path when the store fails', async () => {
    vi.spyOn(voices, 'readVoice').mockRejectedValue(new Error('C:\\secret\\voice.json'));
    const response = await post(ask('scene-a'));
    expect(response.status).toBe(500);
    expect(await errorOf(response)).toBe('The voice could not be started. Nothing was changed.');
    expect(runs.startVoiceRun).not.toHaveBeenCalled();
  });
});
