import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { googleSpeech, soundFromReply } from '../google';
import { SpeakError, type SpeakErrorKind } from '../types';
import { base64Of, speechReply, tone24k, wavOf } from './sound24k';

const KEY = 'invented-key-123';
const SERVICE_TEXT = 'secret service detail xyz';
const SCRIPT = 'A private invented script about nothing.';
const GOOD = base64Of(wavOf(tone24k(1), 24_000));

function stubFetch(response: Response | Error): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function failure(): Promise<SpeakError> {
  try {
    await googleSpeech.speak(SCRIPT, 'Charon', new AbortController().signal);
  } catch (error) {
    expect(error).toBeInstanceOf(SpeakError);
    return error as SpeakError;
  }
  throw new Error('expected a SpeakError');
}

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', KEY);
  vi.stubEnv('GOOGLE_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('googleSpeech request', () => {
  it('sends the tried request, without sample_rate', async () => {
    const fetchMock = stubFetch(Response.json(speechReply(GOOD)));
    const out = await googleSpeech.speak(`  ${SCRIPT}\nSecond line.  `, 'Charon', new AbortController().signal);
    expect(out.length).toBe(16_000);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    expect(JSON.parse(init.body as string)).toEqual({
      model: 'gemini-3.8-flash-tts',
      store: false,
      input: [{ type: 'user_input', content: [{ type: 'text', text: `${SCRIPT}\nSecond line.` }] }],
      response_format: { type: 'audio', mime_type: 'audio/wav' },
      generation_config: { speech_config: [{ voice: 'Charon' }] },
    });
    expect(init.body as string).not.toContain('sample_rate');
  });
});

describe('soundFromReply', () => {
  it('finds the sound behind other steps and contents', () => {
    expect(soundFromReply(speechReply(GOOD)).length).toBe(24_000);
  });

  it('takes the first audio with text data', () => {
    const reply = speechReply(GOOD);
    (reply.steps as Array<{ content?: unknown[] }>)[2]?.content?.unshift({ type: 'audio', data: 5 });
    expect(soundFromReply(reply).length).toBe(24_000);
  });

  it.each([
    ['no audio content', { status: 'completed', steps: [{ content: [{ type: 'text', text: 'x' }] }] }],
    ['no steps', { status: 'completed' }],
    ['data that is no text', speechReply(5 as unknown as string)],
    ['a 16 kHz WAV', speechReply(base64Of(wavOf(tone24k(1), 16_000)))],
    ['an empty WAV', speechReply(base64Of(wavOf(new Int16Array(0), 24_000)))],
    ['data that is no WAV', speechReply('AAAA')],
    ['an answer of the wrong shape', 'text'],
  ])('is a bad reply for %s', (_name, reply) => {
    expect(() => soundFromReply(reply)).toThrowError(expect.objectContaining({ kind: 'bad-reply' }));
  });

  it('is failed for another status', () => {
    expect(() => soundFromReply({ ...speechReply(GOOD), status: 'failed' })).toThrowError(expect.objectContaining({ kind: 'failed' }));
  });
});

describe('googleSpeech errors', () => {
  it.each(['', '   '])('without a key (%j) does not call fetch', async (value) => {
    vi.stubEnv('GEMINI_API_KEY', value);
    const fetchMock = stubFetch(Response.json(speechReply(GOOD)));
    const error = await failure();
    expect(error.kind).toBe('no-key');
    expect(error.message).toBe('A generated voice needs a Google key. Add GEMINI_API_KEY to apps/story/.env.local and restart the app.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const cases: Array<[string, () => Response | Error, SpeakErrorKind, string]> = [
    ['key refused', () => new Response(SERVICE_TEXT, { status: 403 }), 'no-key', 'Google rejected the key. Check GEMINI_API_KEY in apps/story/.env.local.'],
    [
      '429',
      () => new Response(SERVICE_TEXT, { status: 429 }),
      'rate-limit',
      "Google's limit for this key is reached. Wait a minute and try again. If that does not help, the free amount of the day is used up: try again tomorrow.",
    ],
    ['timeout', () => new DOMException(SERVICE_TEXT, 'TimeoutError'), 'timeout', 'Google did not answer within 3 minutes. Try again, or with a shorter script.'],
    ['fetch failed', () => new TypeError(SERVICE_TEXT), 'unreachable', 'Could not reach Google. Check the internet connection and try again.'],
    ['not JSON', () => new Response(`no json ${SERVICE_TEXT}`), 'bad-reply', "Google's answer had no usable sound. Try again."],
    ['503', () => new Response(SERVICE_TEXT, { status: 503 }), 'failed', 'Google could not make the voice (error 503).'],
    ['another error', () => new Error(SERVICE_TEXT), 'failed', 'Google could not make the voice.'],
  ];

  it.each(cases)('%s', async (_name, make, kind, message) => {
    stubFetch(make());
    const error = await failure();
    expect(error.kind).toBe(kind);
    expect(error.message).toBe(message);
    for (const secret of [KEY, SCRIPT, SERVICE_TEXT]) expect(error.message).not.toContain(secret);
  });

  it('gives bad-reply for an answer without sound', async () => {
    stubFetch(Response.json({ status: 'completed', steps: [] }));
    expect((await failure()).kind).toBe('bad-reply');
  });
});
