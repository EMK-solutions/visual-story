import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { googleTranscription, wordsFromReply } from '../google';
import { TranscribeError, type TranscribeErrorKind } from '../types';
import { googleReply, REPLY_WORD_COUNT, wordAnnotation } from './google-reply';

const KEY = 'invented-key-123';
const SERVICE_TEXT = 'secret service detail xyz';
const sound = { bytes: new Uint8Array([1, 2, 3, 250]), mimeType: 'audio/wav' };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function stubFetch(response: Response | Error): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function failure(): Promise<TranscribeError> {
  try {
    await googleTranscription.transcribe(sound, new AbortController().signal);
  } catch (error) {
    expect(error).toBeInstanceOf(TranscribeError);
    return error as TranscribeError;
  }
  throw new Error('expected a TranscribeError');
}

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', KEY);
  vi.stubEnv('GOOGLE_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('googleTranscription request', () => {
  it('sends the tried request with the key in a header only', async () => {
    const fetchMock = stubFetch(jsonResponse(googleReply()));
    const signal = new AbortController().signal;
    const words = await googleTranscription.transcribe(sound, signal);

    expect(words).toHaveLength(REPLY_WORD_COUNT);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(url).not.toContain(KEY);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    expect(init.signal).toBe(signal);
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('gemini-transcribe-1');
    expect(body.store).toBe(false);
    expect(body.input).toEqual([{ type: 'audio', data: 'AQID+g==', mime_type: 'audio/wav' }]);
    expect(body.generation_config.transcription_config).toEqual({
      mode: { type: 'verbatim', timestamp_granularities: ['word'] },
      language_codes: ['en-US'],
    });
    expect(init.body as string).not.toContain(KEY);
  });

  it('uses GOOGLE_API_KEY when GEMINI_API_KEY is empty', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('GOOGLE_API_KEY', 'other-invented-key');
    const fetchMock = stubFetch(jsonResponse(googleReply()));
    await googleTranscription.transcribe(sound, new AbortController().signal);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('other-invented-key');
  });
});

describe('wordsFromReply', () => {
  it('returns the words in order with seconds', () => {
    const words = wordsFromReply(googleReply());
    expect(words).toHaveLength(REPLY_WORD_COUNT);
    expect(words[0]).toEqual({ text: 'Payments', startSeconds: 0, endSeconds: 0.62 });
    expect(words[2]).toEqual({ text: 'Every', startSeconds: 1.48, endSeconds: 1.8 });
    expect(words[3]).toEqual({ text: 'order', startSeconds: 1.8, endSeconds: 2 });
  });

  it('skips other annotations, steps without content and blank words', () => {
    const reply = googleReply([
      { type: 'citation', text: 'x' },
      wordAnnotation('  ', '0.1s', '0.2s'),
      wordAnnotation('Hello', '0.3s', '0.5s'),
    ]);
    (reply.steps as unknown[]).push({ type: 'thought' }, { type: 'other', content: 'text' }, { content: [null, { annotations: 'x' }] }, null);
    expect(wordsFromReply(reply)).toEqual([{ text: 'Hello', startSeconds: 0.3, endSeconds: 0.5 }]);
  });

  it('gives an empty list for a valid answer without words', () => {
    expect(wordsFromReply({ status: 'completed', steps: [] })).toEqual([]);
    expect(wordsFromReply({})).toEqual([]);
  });

  it('refuses unreadable or missing offsets', () => {
    for (const annotation of [
      wordAnnotation('Hello', 'soon', '0.5s'),
      wordAnnotation('Hello', '0.3s', undefined),
      wordAnnotation('Hello', '-1s', '0.5s'),
      { type: 'word_info', text: 'Hello', start_offset: 0.3, end_offset: 0.5 },
    ]) {
      expect(() => wordsFromReply(googleReply([annotation]))).toThrowError(expect.objectContaining({ kind: 'bad-reply' }));
    }
  });

  it('refuses a missing start after the first word', () => {
    const reply = googleReply([wordAnnotation('One', undefined, '0.5s'), wordAnnotation('Two', undefined, '0.9s')]);
    expect(() => wordsFromReply(reply)).toThrowError(expect.objectContaining({ kind: 'bad-reply' }));
  });

  it('gives failed for a status other than completed', () => {
    expect(() => wordsFromReply({ ...googleReply(), status: 'failed' })).toThrowError(expect.objectContaining({ kind: 'failed' }));
  });

  it.each([
    ['incomplete', true],
    ['failed', false],
  ])('says whether an answer with the status %s was probably paid', (status, isAnswered) => {
    expect(() => wordsFromReply({ ...googleReply(), status })).toThrowError(expect.objectContaining({ kind: 'failed', isAnswered }));
  });

  it('refuses an answer of the wrong shape', () => {
    expect(() => wordsFromReply('text')).toThrowError(expect.objectContaining({ kind: 'bad-reply' }));
    expect(() => wordsFromReply({ steps: 'no' })).toThrowError(expect.objectContaining({ kind: 'bad-reply' }));
  });
});

describe('googleTranscription errors', () => {
  it('says that Google was not reached when the connection breaks in the middle of the answer', async () => {
    const response = jsonResponse(googleReply());
    vi.spyOn(response, 'json').mockRejectedValue(new TypeError('terminated'));
    stubFetch(response);
    expect((await failure()).kind).toBe('unreachable');
  });

  it.each(['', '   '])('without a key (%j) does not call fetch', async (value) => {
    vi.stubEnv('GEMINI_API_KEY', value);
    const fetchMock = stubFetch(jsonResponse(googleReply()));
    const error = await failure();
    expect(error.kind).toBe('no-key');
    expect(error.message).toContain('GEMINI_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const cases: Array<[string, () => Response | Error, TranscribeErrorKind, RegExp]> = [
    ['400 with API_KEY_INVALID', () => new Response(`{"error":"API_KEY_INVALID ${SERVICE_TEXT}"}`, { status: 400 }), 'no-key', /rejected the key/],
    ['400 with "API key not valid"', () => new Response(`API key not valid ${SERVICE_TEXT}`, { status: 400 }), 'no-key', /rejected the key/],
    ['400 without it', () => new Response(SERVICE_TEXT, { status: 400 }), 'failed', /error 400/],
    ['401', () => new Response(SERVICE_TEXT, { status: 401 }), 'no-key', /rejected the key/],
    ['403', () => new Response(SERVICE_TEXT, { status: 403 }), 'no-key', /rejected the key/],
    ['429', () => new Response(SERVICE_TEXT, { status: 429 }), 'rate-limit', /limit for this key/],
    ['503', () => new Response(SERVICE_TEXT, { status: 503 }), 'failed', /error 503/],
    ['TypeError', () => new TypeError(`fetch failed ${SERVICE_TEXT}`), 'unreachable', /Could not reach Google/],
    ['TimeoutError', () => new DOMException(SERVICE_TEXT, 'TimeoutError'), 'timeout', /^Google did not answer in time\. Try again\.$/],
    ['an answer that is not JSON', () => new Response(`not json ${SERVICE_TEXT}`, { status: 200 }), 'bad-reply', /no usable word times/],
  ];

  it.each(cases)('%s', async (_name, make, kind, message) => {
    stubFetch(make());
    const error = await failure();
    expect(error.kind).toBe(kind);
    expect(error.message).toMatch(message);
    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain(SERVICE_TEXT);
  });
});
