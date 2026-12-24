// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_VOICE } from '@/lib/story-voice';
import { addOwnRecording, deleteRecording, findRecordingWords, keepOriginal } from '../voice-api';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';

const RECORDINGS = `/api/storyboards/${DOC_ID}/voice/recordings`;
const SOUND = { wav: new Blob(['wav!'], { type: 'audio/wav' }), recording: { source: 'video-file' as const, name: 'intro.mp4', videoOffsetSeconds: 0.5 } };
const ORIGINAL = { blob: new File(['film'], 'intro.mp4', { type: 'video/mp4' }), extension: 'mp4' as const };
const TRANSCRIPT = { words: [{ text: 'Hello', startSeconds: 0, endSeconds: 1 }], durationSeconds: 1 };

const CALLS: [string, string, () => Promise<unknown>][] = [
  ['save a sound', `POST ${RECORDINGS}`, () => addOwnRecording(DOC_ID, SOUND)],
  ['find words', `POST ${RECORDINGS}/r7/transcribe`, () => findRecordingWords(DOC_ID, 'r7')],
  ['keep the original', `PUT ${RECORDINGS}/r7/original`, () => keepOriginal(DOC_ID, 'r7', ORIGINAL)],
  ['delete', `DELETE ${RECORDINGS}/r7`, () => deleteRecording(DOC_ID, 'r7')],
];

afterEach(() => vi.unstubAllGlobals());

describe('the calls for recordings', () => {
  it('sends the sound and what it is as a form', async () => {
    const { calls } = fakeApi({ [`POST ${RECORDINGS}`]: () => jsonResponse({ voice: EMPTY_VOICE, recordingId: 'r7' }, 201) });
    expect(await addOwnRecording(DOC_ID, SOUND)).toBe('r7');
    const form = calls[0].init?.body as FormData;
    expect([...form.keys()]).toEqual(['sound', 'recording']);
    expect((form.get('sound') as File).size).toBe(4);
    expect(JSON.parse(String(form.get('recording')))).toEqual(SOUND.recording);
    // The browser writes it, with the boundary of the form.
    expect(calls[0].init?.headers).toBeUndefined();
  });

  it('sends the original as it is, with its extension', async () => {
    const { calls } = fakeApi({ [`PUT ${RECORDINGS}/r7/original`]: () => jsonResponse({ voice: EMPTY_VOICE }) });
    await keepOriginal(DOC_ID, 'r7', ORIGINAL);
    expect(calls[0].url).toBe(`${RECORDINGS}/r7/original?extension=mp4`);
    expect(calls[0].init?.body).toBe(ORIGINAL.blob);
  });

  it('finds words and deletes without a body', async () => {
    const { calls } = fakeApi({
      [`POST ${RECORDINGS}/r7/transcribe`]: () => jsonResponse({ transcript: TRANSCRIPT }),
      [`DELETE ${RECORDINGS}/r7`]: () => jsonResponse({ voice: EMPTY_VOICE }),
    });
    await findRecordingWords(DOC_ID, 'r7');
    await deleteRecording(DOC_ID, 'r7');
    expect(calls.map(({ method, init }) => [method, init?.body])).toEqual([['POST', undefined], ['DELETE', undefined]]);
  });

  it.each(CALLS)('says why it could not: %s', async (_name, route, call) => {
    fakeApi({ [route]: () => jsonResponse({ error: 'Why not.' }, 409) });
    await expect(call()).rejects.toThrow('Why not.');
    fakeApi({ [route]: () => jsonResponse({}) });
    await expect(call()).rejects.toThrow(/could not be read\./);
    fakeApi({
      [route]: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await expect(call()).rejects.toThrow('No connection to the app.');
  });
});
