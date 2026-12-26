const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_BAD_REQUEST = 400;
const HTTP_RATE_LIMIT = 429;

export type GoogleFailure = 'missing-key' | 'rejected-key' | 'rate-limit' | 'timeout' | 'unreachable' | 'not-json' | 'failed';

/** Its message is the failure word only: never the service's text, never the key. */
export class GoogleRequestError extends Error {
  readonly failure: GoogleFailure;
  /** The HTTP status; null when there was no answer. */
  readonly status: number | null;

  constructor(failure: GoogleFailure, status: number | null = null) {
    super(failure);
    this.name = 'GoogleRequestError';
    this.failure = failure;
    this.status = status;
  }
}

function apiKey(): string | undefined {
  for (const value of [process.env.GEMINI_API_KEY, process.env.GOOGLE_API_KEY]) {
    if (value !== undefined && value.trim() !== '') return value.trim();
  }
  return undefined;
}

async function errorFor(response: Response): Promise<GoogleRequestError> {
  const { status } = response;
  if (status === HTTP_UNAUTHORIZED || status === HTTP_FORBIDDEN) return new GoogleRequestError('rejected-key', status);
  if (status === HTTP_BAD_REQUEST) {
    const body = await response.text().catch(() => '');
    if (body.includes('API_KEY_INVALID') || body.includes('API key not valid')) return new GoogleRequestError('rejected-key', status);
  }
  if (status === HTTP_RATE_LIMIT) return new GoogleRequestError('rate-limit', status);
  return new GoogleRequestError('failed', status);
}

/** `fetch` of Node gives up by itself when no answer starts within 5 minutes, also when the signal allows more. */
const FETCH_TIMEOUT_CODES: readonly unknown[] = ['UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'];

const isFetchTimeout = ({ cause }: Error): boolean =>
  typeof cause === 'object' && cause !== null && FETCH_TIMEOUT_CODES.includes((cause as { code?: unknown }).code);

function fetchError(error: unknown): GoogleRequestError {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return new GoogleRequestError('timeout');
  if (error instanceof TypeError && isFetchTimeout(error)) return new GoogleRequestError('timeout');
  if (error instanceof TypeError) return new GoogleRequestError('unreachable');
  return new GoogleRequestError('failed');
}

/**
 * Sends one request with `store: false` and answers its JSON. The key goes in a header only.
 * Plain `fetch`, never repeated: tests see what is sent.
 */
export async function postInteraction(body: Record<string, unknown>, signal: AbortSignal): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new GoogleRequestError('missing-key');
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ ...body, store: false }),
      signal,
    });
  } catch (error) {
    throw fetchError(error);
  }
  if (!response.ok) throw await errorFor(response);
  try {
    return await response.json();
  } catch (error) {
    // Not JSON is a bad answer; anything else is a connection that broke, or the time limit.
    throw error instanceof SyntaxError ? new GoogleRequestError('not-json') : fetchError(error);
  }
}

function listIn(value: unknown, key: string): unknown[] {
  if (typeof value !== 'object' || value === null) return [];
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) ? list : [];
}

/** Every entry of `steps[].content[]` of an answer; parts of another shape are skipped. */
export function contentOf(reply: unknown): unknown[] {
  return listIn(reply, 'steps').flatMap((step) => listIn(step, 'content'));
}
