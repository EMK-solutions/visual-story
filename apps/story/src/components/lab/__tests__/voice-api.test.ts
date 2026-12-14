import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchVoice, speakScript } from '../voice-api';

const REQUEST = { name: 'my-script', text: 'One. Two.', voice: 'Sulafat', replaceRecording: false } as const;
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('speakScript', () => {
  it('posts the request and answers "made" for 200', async () => {
    fetchMock.mockResolvedValue(reply(200, { name: 'my-script', durationSeconds: 3 }));
    await expect(speakScript({ ...REQUEST, replaceRecording: true })).resolves.toBe('made');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/speak');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ ...REQUEST, replaceRecording: true });
  });

  it('answers "own-recording" for 409 own-recording', async () => {
    fetchMock.mockResolvedValue(reply(409, { error: 'This story has your own recording.', kind: 'own-recording' }));
    await expect(speakScript(REQUEST)).resolves.toBe('own-recording');
  });

  it('throws the route text for 409 changed', async () => {
    fetchMock.mockResolvedValue(reply(409, { error: 'The voice of this story was changed meanwhile.', kind: 'changed' }));
    await expect(speakScript(REQUEST)).rejects.toThrow('The voice of this story was changed meanwhile.');
  });

  it('throws the route text for 429', async () => {
    fetchMock.mockResolvedValue(reply(429, { error: 'Google asks to wait.', kind: 'rate-limit' }));
    await expect(speakScript(REQUEST)).rejects.toThrow('Google asks to wait.');
  });

  it('throws a generic text when the answer has no error', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 500 }));
    await expect(speakScript(REQUEST)).rejects.toThrow('Request failed (500)');
  });
});

describe('fetchVoice', () => {
  it('answers the origin, and {} when the answer has none', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { hasSound: true, record: null, origin: { source: 'generated', voice: 'Sulafat' } }));
    expect(await fetchVoice('a')).toEqual({ hasSound: true, record: null, origin: { source: 'generated', voice: 'Sulafat' } });
    fetchMock.mockResolvedValueOnce(reply(200, { hasSound: false, record: null }));
    expect(await fetchVoice('a')).toEqual({ hasSound: false, record: null, origin: {} });
  });
});
