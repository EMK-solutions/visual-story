import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contentOf, GoogleRequestError, postInteraction, type GoogleFailure } from '../google-interactions';

const KEY = 'invented-key-123';
const SERVICE_TEXT = 'secret service detail xyz';

function stubFetch(response: Response | Error): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function failureOf(): Promise<GoogleRequestError> {
  try {
    await postInteraction({ model: 'm' }, new AbortController().signal);
  } catch (error) {
    expect(error).toBeInstanceOf(GoogleRequestError);
    return error as GoogleRequestError;
  }
  throw new Error('expected a GoogleRequestError');
}

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', KEY);
  vi.stubEnv('GOOGLE_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('postInteraction request', () => {
  it('sends the body with store false and the key in a header only', async () => {
    const fetchMock = stubFetch(Response.json({ ok: 1 }));
    const signal = new AbortController().signal;
    expect(await postInteraction({ model: 'm' }, signal)).toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(url).not.toContain(KEY);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    expect(init.signal).toBe(signal);
    expect(JSON.parse(init.body as string)).toEqual({ model: 'm', store: false });
    expect(init.body as string).not.toContain(KEY);
  });

  it('uses GOOGLE_API_KEY as second choice', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('GOOGLE_API_KEY', 'other-invented-key');
    const fetchMock = stubFetch(Response.json({}));
    await postInteraction({}, new AbortController().signal);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('other-invented-key');
  });

  it.each(['', '   '])('sends nothing for a blank key (%j)', async (value) => {
    vi.stubEnv('GEMINI_API_KEY', value);
    const fetchMock = stubFetch(Response.json({}));
    expect((await failureOf()).failure).toBe('missing-key');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('postInteraction failures', () => {
  const cases: Array<[string, () => Response | Error, GoogleFailure, number | null]> = [
    ['400 with API_KEY_INVALID', () => new Response(`API_KEY_INVALID ${SERVICE_TEXT}`, { status: 400 }), 'rejected-key', 400],
    ['400 with "API key not valid"', () => new Response(`API key not valid ${SERVICE_TEXT}`, { status: 400 }), 'rejected-key', 400],
    ['400 without it', () => new Response(SERVICE_TEXT, { status: 400 }), 'failed', 400],
    ['401', () => new Response(SERVICE_TEXT, { status: 401 }), 'rejected-key', 401],
    ['403', () => new Response(SERVICE_TEXT, { status: 403 }), 'rejected-key', 403],
    ['429', () => new Response(SERVICE_TEXT, { status: 429 }), 'rate-limit', 429],
    ['503', () => new Response(SERVICE_TEXT, { status: 503 }), 'failed', 503],
    ['TypeError', () => new TypeError(`fetch failed ${SERVICE_TEXT}`), 'unreachable', null],
    ['TimeoutError', () => new DOMException(SERVICE_TEXT, 'TimeoutError'), 'timeout', null],
    ['the time limit of fetch itself', () => new TypeError('fetch failed', { cause: { code: 'UND_ERR_HEADERS_TIMEOUT' } }), 'timeout', null],
    ['AbortError', () => new DOMException(SERVICE_TEXT, 'AbortError'), 'timeout', null],
    ['another error', () => new Error(SERVICE_TEXT), 'failed', null],
    ['an answer that is not JSON', () => new Response(`not json ${SERVICE_TEXT}`, { status: 200 }), 'not-json', null],
  ];

  it.each(cases)('%s', async (_name, make, failure, status) => {
    stubFetch(make());
    const error = await failureOf();
    expect(error.failure).toBe(failure);
    expect(error.status).toBe(status);
    expect(error.message).toBe(failure);
    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain(SERVICE_TEXT);
  });

  it('is unreachable when the connection breaks in the middle of the answer', async () => {
    const response = Response.json({});
    vi.spyOn(response, 'json').mockRejectedValue(new TypeError('terminated'));
    stubFetch(response);
    expect((await failureOf()).failure).toBe('unreachable');
  });

  it('sends one request even after an error', async () => {
    const fetchMock = stubFetch(new Response(SERVICE_TEXT, { status: 503 }));
    await failureOf();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('contentOf', () => {
  it('joins the content of every step in order', () => {
    expect(contentOf({ steps: [{ content: [1, 2] }, { content: [3] }] })).toEqual([1, 2, 3]);
  });

  it.each([
    ['text', 'text'],
    ['null', null],
    ['no steps', {}],
    ['steps that is no list', { steps: 'x' }],
    ['steps of odd shape', { steps: [null, 5, { content: 'text' }, { type: 'thought' }] }],
  ])('gives nothing for %s', (_name, reply) => {
    expect(contentOf(reply)).toEqual([]);
  });
});
