import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_SAMPLE_RATE, encodeSamples, readVoiceWav } from '@/lib/wav';

const mocks = vi.hoisted(() => ({ readRecordingSound: vi.fn() }));
vi.mock('@/lib/server/story-voices', () => ({ readRecordingSound: mocks.readRecordingSound }));

import { POST } from '../[id]/voice/joined/route';

const ID = 'story-1a2b3c';
const HEADER_BYTES = 44;
const RUN = { recordingId: 'r1', fromSeconds: 0, toSeconds: 1, startSeconds: 0.5 };
const BODY = { runs: [RUN], durationSeconds: 2 };
const wav = (seconds: number): Uint8Array => new Uint8Array(encodeSamples(new Int16Array(seconds * VOICE_SAMPLE_RATE).fill(7)));

const post = (body: unknown, id = ID): Promise<Response> =>
  POST(new NextRequest('http://localhost/api/storyboards/x/voice/joined', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
async function failure(body: unknown, id?: string): Promise<[number, string]> {
  const response = await post(body, id);
  return [response.status, ((await response.json()) as { error: string }).error];
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  mocks.readRecordingSound.mockReset().mockResolvedValue(wav(1));
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/storyboards/[id]/voice/joined', () => {
  it('answers the WAV with its type and length', async () => {
    const response = await post(BODY);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('audio/wav');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(bytes.byteLength).toBe(HEADER_BYTES + 2 * VOICE_SAMPLE_RATE * 2);
    expect(response.headers.get('content-length')).toBe(String(bytes.byteLength));
    const read = readVoiceWav(bytes);
    if (!read.ok) throw new Error(read.reason);
    expect([0.4, 0.6, 1.4, 1.6].map((time) => read.sound.samples[time * VOICE_SAMPLE_RATE])).toEqual([0, 7, 7, 0]);
    expect(mocks.readRecordingSound.mock.calls).toEqual([[ID, 'r1']]);
  });

  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post(BODY)).status).toBe(401);
    expect(mocks.readRecordingSound).not.toHaveBeenCalled();
  });

  it('refuses a bad id, a bad body and a sound that is too long', async () => {
    expect((await failure(BODY, '../x'))[0]).toBe(400);
    for (const bad of ['{', {}, { ...BODY, runs: [] }, { ...BODY, runs: [{ ...RUN, recordingId: '../r1' }] }, { ...BODY, durationSeconds: 1 }]) expect((await failure(bad))[0]).toBe(400);
    expect(await failure({ ...BODY, durationSeconds: 3601 })).toEqual([413, 'The sound is longer than 60 minutes.']);
    expect(mocks.readRecordingSound).not.toHaveBeenCalled();
  });

  it('is 404 when a recording is missing', async () => {
    mocks.readRecordingSound.mockResolvedValue(null);
    expect((await failure(BODY))[0]).toBe(404);
  });

  it('is 500 without the reason when a sound cannot be read', async () => {
    const FAILED = [500, 'The sound could not be joined. Nothing was changed.'];
    mocks.readRecordingSound.mockRejectedValue(new Error('EBUSY C:/secret/r1.wav'));
    expect(await failure(BODY)).toEqual(FAILED);
    mocks.readRecordingSound.mockResolvedValue(new Uint8Array(100));
    expect(await failure(BODY)).toEqual(FAILED);
  });
});
