import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_VOICE, type StoryVoice } from '@/lib/story-voice';
import { VOICE_SAMPLE_RATE, encodeSamples, wavBytes } from '@/lib/wav';

const store = vi.hoisted(() => ({ readVoiceView: vi.fn(), changeVoice: vi.fn(), addRecording: vi.fn(), readRecordingSound: vi.fn() }));
vi.mock('@/lib/server/story-voices', () => store);

import { GET, PATCH } from '../[id]/voice/route';
import { POST } from '../[id]/voice/recordings/route';
import { DELETE, GET as GET_SOUND } from '../[id]/voice/recordings/[recordingId]/route';

const ID = 'parcel-1a2b3c';
const VOICE: StoryVoice = { ...EMPTY_VOICE, recordingsMade: 1, recordings: [{ id: 'r1', source: 'microphone', name: 'Take', durationSeconds: 1 }] };
const PART = { recordingId: 'r1', fromSeconds: 0, toSeconds: 1 };
const URL_BASE = `http://localhost/api/storyboards/${ID}/voice`;
const SECRET = 'C:\\secret\\voice.json';

const wav = (seconds: number): Blob => new Blob([encodeSamples(new Int16Array(seconds * VOICE_SAMPLE_RATE))]);
const of = (id = ID, recordingId = 'r1') => ({ params: Promise.resolve({ id, recordingId }) });
const request = (method: string, body?: BodyInit, headers?: Record<string, string>) => new NextRequest(URL_BASE, { method, body, headers });
const patch = (body: unknown, id = ID) => PATCH(request('PATCH', typeof body === 'string' ? body : JSON.stringify(body)), of(id));
const form = (recording: unknown, sound: Blob | null = wav(1)): FormData => {
  const data = new FormData();
  if (sound !== null) data.set('sound', sound, 'sound.wav');
  data.set('recording', JSON.stringify(recording));
  return data;
};
const post = (body: FormData, id = ID) => POST(request('POST', body), of(id));
const MICROPHONE = { source: 'microphone', name: 'Take' };
const errorOf = async (response: Response): Promise<string> => ((await response.json()) as { error: string }).error;

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  store.readVoiceView.mockResolvedValue({ voice: VOICE, transcripts: {} });
  store.changeVoice.mockImplementation(async (_id: string, change: (voice: StoryVoice) => StoryVoice) => ({ kind: 'ok', value: change(VOICE) }));
  store.addRecording.mockResolvedValue({ kind: 'ok', value: { voice: VOICE, recordingId: 'r1' } });
  store.readRecordingSound.mockResolvedValue(new Uint8Array([1, 2, 3]));
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

const askAll = (id = ID, recordingId = 'r1') => [
  () => GET(request('GET'), of(id)),
  () => patch({ scenes: { 'scene-a': { own: [PART] } } }, id),
  () => post(form(MICROPHONE), id),
  () => GET_SOUND(request('GET'), of(id, recordingId)),
  () => DELETE(request('DELETE'), of(id, recordingId)),
];

describe('the routes of a voice', () => {
  it('need an account outside development and never ask the store', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const ask of askAll()) expect((await ask()).status).toBe(401);
    for (const asked of Object.values(store)) expect(asked).not.toHaveBeenCalled();
  });

  it('answer 400 for a bad storyboard id', async () => {
    for (const ask of askAll('../x')) expect((await ask()).status).toBe(400);
    for (const asked of Object.values(store)) expect(asked).not.toHaveBeenCalled();
  });

  it('answer 400 for a bad recording id', async () => {
    expect((await GET_SOUND(request('GET'), of(ID, '../r1'))).status).toBe(400);
    expect((await DELETE(request('DELETE'), of(ID, 'r0'))).status).toBe(400);
    expect(store.readRecordingSound).not.toHaveBeenCalled();
    expect(store.changeVoice).not.toHaveBeenCalled();
  });

  it('answer 404 for what is not there', async () => {
    store.readVoiceView.mockResolvedValue(null);
    store.readRecordingSound.mockResolvedValue(null);
    store.addRecording.mockResolvedValue({ kind: 'missing' });
    store.changeVoice.mockResolvedValue({ kind: 'missing' });
    for (const ask of askAll()) expect((await ask()).status).toBe(404);
  });

  it('answer 500 without the path when the store throws', async () => {
    for (const asked of Object.values(store)) asked.mockRejectedValue(new Error(SECRET));
    for (const ask of askAll()) {
      const response = await ask();
      expect(response.status).toBe(500);
      const error = await errorOf(response);
      expect(error).toMatch(/Nothing was changed\.$/);
      expect(error).not.toContain('secret');
    }
  });
});

describe('/voice', () => {
  it('GET answers the view', async () => {
    const response = await GET(request('GET'), of());
    expect(await response.json()).toEqual({ voice: VOICE, transcripts: {} });
  });

  it('PATCH changes the scenes and answers the voice', async () => {
    const response = await patch({ scenes: { 'scene-a': { own: [PART] } } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ voice: { ...VOICE, scenes: { 'scene-a': { own: [PART], use: 'own' } } } });
    expect(store.changeVoice).toHaveBeenCalledWith(ID, expect.any(Function));
  });

  it('PATCH puts the recordings in a new order', async () => {
    const other = { ...VOICE.recordings[0], id: 'r2' };
    const voice = { ...VOICE, recordingsMade: 2, recordings: [...VOICE.recordings, other] };
    store.changeVoice.mockImplementation(async (_id: string, change: (voice: StoryVoice) => StoryVoice) => ({ kind: 'ok', value: change(voice) }));
    const response = await patch({ order: ['r2', 'r1', 'r9'] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ voice: { ...voice, recordings: [other, VOICE.recordings[0]] } });
  });

  it('PATCH refuses an order that is none, and one beside changes of scenes', async () => {
    const both = { order: ['r1'], scenes: { 'scene-a': { own: [PART] } } };
    for (const body of [both, { order: [] }, { order: ['r1', 'r1'] }, { order: ['../r1'] }, { order: 'r1' }]) expect((await patch(body)).status).toBe(400);
    expect(store.changeVoice).not.toHaveBeenCalled();
  });

  it('PATCH refuses a body that is not the changes of scenes', async () => {
    const many = Object.fromEntries(Array.from({ length: 41 }, (_, index) => [`scene-${index}`, { use: 'own' }]));
    for (const body of ['{', {}, { scenes: {} }, { scenes: many }, { scenes: { 'scene-a': { use: 'own' } }, more: 1 }, { scenes: { 'scene-a': { speed: 2 } } }]) {
      expect((await patch(body)).status).toBe(400);
    }
    expect(store.changeVoice).not.toHaveBeenCalled();
  });

  it('PATCH answers 409 when the result is no voice', async () => {
    store.changeVoice.mockResolvedValue({ kind: 'invalid' });
    expect((await patch({ scenes: { 'scene-a': { own: [PART] } } })).status).toBe(409);
  });
});

describe('POST /voice/recordings', () => {
  it('adds the recording and answers 201', async () => {
    const response = await post(form(MICROPHONE, wav(2)));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ voice: VOICE, recordingId: 'r1' });
    const [id, recording, sound] = store.addRecording.mock.calls[0] as [string, unknown, Uint8Array];
    expect([id, recording, sound.byteLength]).toEqual([ID, MICROPHONE, 44 + 2 * 2 * VOICE_SAMPLE_RATE]);
  });

  it('hands on the offset of a video', async () => {
    const video = { source: 'video-file', name: 'talk.mov', videoOffsetSeconds: -0.2 };
    expect((await post(form(video))).status).toBe(201);
    expect(store.addRecording.mock.calls[0]?.[1]).toEqual(video);
  });

  it('refuses a form that does not fit', async () => {
    const bodies = [
      form(MICROPHONE, null),
      form(MICROPHONE, new Blob(['not a sound at all'])),
      form({ source: 'generated', name: 'Take' }),
      form({ ...MICROPHONE, videoOffsetSeconds: 1 }),
    ];
    for (const body of bodies) expect((await post(body)).status).toBe(400);
    expect((await POST(request('POST', 'no form'), of())).status).toBe(400);
    expect(store.addRecording).not.toHaveBeenCalled();
  });

  it('answers 413 for a sound of 901 s', async () => {
    const response = await post(form(MICROPHONE, wav(901)));
    expect(response.status).toBe(413);
    expect(await errorOf(response)).toBe('The recording is longer than 15 minutes.');
    expect(store.addRecording).not.toHaveBeenCalled();
  });

  it('answers 413 by the declared length before reading the form', async () => {
    const declared = { 'content-length': String(wavBytes(900) + 1024 * 1024) };
    expect((await POST(request('POST', 'x', declared), of())).status).toBe(413);
    expect(store.addRecording).not.toHaveBeenCalled();
  });

  it('answers 409 when the storyboard is full', async () => {
    store.addRecording.mockResolvedValue({ kind: 'full' });
    expect((await post(form(MICROPHONE))).status).toBe(409);
  });
});

describe('/voice/recordings/[recordingId]', () => {
  it('GET answers the WAV with its length', async () => {
    const response = await GET_SOUND(request('GET'), of());
    expect(response.headers.get('content-type')).toBe('audio/wav');
    expect(response.headers.get('content-length')).toBe('3');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(store.readRecordingSound).toHaveBeenCalledWith(ID, 'r1');
  });

  it('DELETE takes the recording out', async () => {
    const response = await DELETE(request('DELETE'), of());
    expect(await response.json()).toEqual({ voice: { ...VOICE, recordings: [] } });
  });

  it('DELETE answers the voice for a recording that is gone', async () => {
    const response = await DELETE(request('DELETE'), of(ID, 'r9'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ voice: VOICE });
  });
});
