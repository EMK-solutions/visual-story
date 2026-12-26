import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TranscribeErrorKind } from '@/lib/server/transcribe';
import { TranscribeError } from '@/lib/server/transcribe/types';
import { FREE_METER } from '@/lib/server/usage/usage-meter';

const mocks = vi.hoisted(() => ({ readRecordingSound: vi.fn(), readRecordingWords: vi.fn(), saveRecordingWords: vi.fn(), transcribeWav: vi.fn() }));
vi.mock('@/lib/server/story-voices', () => ({
  readRecordingSound: mocks.readRecordingSound,
  readRecordingWords: mocks.readRecordingWords,
  saveRecordingWords: mocks.saveRecordingWords,
}));
vi.mock('@/lib/server/transcribe', async () => {
  const types = await import('@/lib/server/transcribe/types');
  return { TranscribeError: types.TranscribeError, transcribeWav: mocks.transcribeWav };
});

import { POST } from '../[id]/voice/recordings/[recordingId]/transcribe/route';

const ID = 'parcel-1a2b3c';
const SOUND = new Uint8Array([1, 2]);
const transcript = { words: [{ text: 'Hi', startSeconds: 0, endSeconds: 0.3 }], durationSeconds: 1 };
const post = (id = ID, recordingId = 'r1') =>
  POST(new NextRequest(`http://localhost/api/storyboards/${id}/voice/recordings/${recordingId}/transcribe`, { method: 'POST' }), {
    params: Promise.resolve({ id, recordingId }),
  });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.readRecordingWords.mockResolvedValue(null);
  mocks.readRecordingSound.mockResolvedValue(SOUND);
  mocks.saveRecordingWords.mockResolvedValue(true);
  mocks.transcribeWav.mockResolvedValue({ service: 'svc', transcript });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe('POST /api/storyboards/[id]/voice/recordings/[recordingId]/transcribe', () => {
  it('saves the words with the service and answers them', async () => {
    const response = await post();
    expect(await response.json()).toEqual({ transcript });
    expect(mocks.transcribeWav).toHaveBeenCalledWith(SOUND, FREE_METER, 900);
    expect(mocks.saveRecordingWords).toHaveBeenCalledWith(ID, 'r1', { service: 'svc', transcript });
  });

  it('answers saved words without asking the service again', async () => {
    mocks.readRecordingWords.mockResolvedValue({ service: 'svc', transcript });
    const response = await post();
    expect(await response.json()).toEqual({ transcript });
    expect(mocks.transcribeWav).not.toHaveBeenCalled();
    expect(mocks.saveRecordingWords).not.toHaveBeenCalled();
  });

  it('asks the service once for two requests at the same time', async () => {
    let saved: unknown = null;
    mocks.readRecordingWords.mockImplementation(async () => saved);
    mocks.saveRecordingWords.mockImplementation(async (_id: string, _recordingId: string, words: unknown) => {
      saved = words;
      return true;
    });
    const responses = await Promise.all([post(), post()]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(await Promise.all(responses.map((response) => response.json()))).toEqual([{ transcript }, { transcript }]);
    expect(mocks.transcribeWav).toHaveBeenCalledTimes(1);
  });

  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post()).status).toBe(401);
    expect(mocks.readRecordingWords).not.toHaveBeenCalled();
    expect(mocks.transcribeWav).not.toHaveBeenCalled();
  });

  it('answers 400 for a bad id', async () => {
    expect((await post('../x')).status).toBe(400);
    expect((await post(ID, '../r1')).status).toBe(400);
    expect(mocks.readRecordingWords).not.toHaveBeenCalled();
  });

  it('answers 404 without a recording', async () => {
    mocks.readRecordingSound.mockResolvedValue(null);
    expect((await post()).status).toBe(404);
    expect(mocks.transcribeWav).not.toHaveBeenCalled();
  });

  it('answers 409 when the recording was deleted meanwhile', async () => {
    mocks.saveRecordingWords.mockResolvedValue(false);
    expect((await post()).status).toBe(409);
  });

  it.each<[TranscribeErrorKind, number]>([
    ['no-key', 401],
    ['bad-sound', 400],
    ['no-speech', 422],
    ['rate-limit', 429],
    ['timeout', 504],
    ['unreachable', 502],
    ['bad-reply', 502],
    ['failed', 502],
  ])('answers %s with status %i and saves nothing', async (kind, status) => {
    mocks.transcribeWav.mockRejectedValue(new TranscribeError(kind, 'Why.'));
    const response = await post();
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: 'Why.', kind });
    expect(mocks.saveRecordingWords).not.toHaveBeenCalled();
  });

  it.each([['readRecordingSound'], ['saveRecordingWords']] as const)('answers 500 without the path when %s fails', async (name) => {
    mocks[name].mockRejectedValue(new Error('C:\\secret\\r1.words.json'));
    const response = await post();
    expect(response.status).toBe(500);
    const { error } = (await response.json()) as { error: string };
    expect(error).toMatch(/Nothing was changed\.$/);
    expect(error).not.toContain('secret');
  });
});
