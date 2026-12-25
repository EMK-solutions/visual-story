/** How the server waits for a model. One operation of the meter must end before its reservation does (ADR-021). */

/** The longest known run took 6 minutes in several answers. An OpenAI answer can be two requests, so both take 20 minutes at most. */
export const MODEL_WAIT_MS = 600_000;

/** `RequestInit` of the browser does not know `dispatcher`. The rest of a request belongs to the client of the provider. */
type FetchOptions = Omit<RequestInit, 'method' | 'body' | 'headers' | 'signal'> & { dispatcher?: unknown };
type AgentClass = new (options: { headersTimeout: number; bodyTimeout: number }) => unknown;

/**
 * By itself, `fetch` of Node gives up when no answer starts within 5 minutes, whatever time the client of a provider
 * has. Only its `dispatcher` can change that, and Node does not export the class of it. So it is taken from the one
 * that `fetch` uses, which is there after the first use of `Response`. `{}` in a runtime without it. Exported for its test.
 */
export function patientFetch(waitMs: number): FetchOptions {
  new Response();
  const inUse = (globalThis as { [key: symbol]: unknown })[Symbol.for('undici.globalDispatcher.1')];
  if (typeof inUse !== 'object' || inUse === null) return {};
  return { dispatcher: new (inUse.constructor as AgentClass)({ headersTimeout: waitMs, bodyTimeout: waitMs }) };
}

/** For the clients of the providers. They never repeat a request by themselves: after a timeout the first one may still be answered, and paid. */
export const MODEL_CLIENT = { timeout: MODEL_WAIT_MS, maxRetries: 0, fetchOptions: patientFetch(MODEL_WAIT_MS) } as const;

export const NO_ANSWER_IN_TIME = 'The model did not answer in time. Try again.';

const RATE_LIMIT = 429;
const FIRST_SERVER_ERROR = 500;
const BUSY_WAITS_MS = [1000, 4000];
/** A service that is busy says so at once. The last request starts at most this long after the first. */
export const BUSY_WITHIN_MS = 60_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The service itself refused the request, so it made no answer. An error without a status can be an answer that got lost. */
function isBusy(error: unknown): boolean {
  const status = error instanceof Error ? (error as { status?: unknown }).status : undefined;
  return typeof status === 'number' && (status === RATE_LIMIT || status >= FIRST_SERVER_ERROR);
}

const SECONDS = /^\d+(\.\d+)?$/;

/** How long a busy service asks to wait: its `retry-after` header, in seconds or as a date. Null without a readable one. */
function askedWaitMs(error: unknown): number | null {
  const headers = error instanceof Error ? (error as { headers?: unknown }).headers : undefined;
  const value = headers instanceof Headers ? headers.get('retry-after')?.trim() : undefined;
  if (value === undefined) return null;
  if (SECONDS.test(value)) return Number(value) * 1000;
  const until = Date.parse(value);
  return Number.isNaN(until) ? null : Math.max(0, until - Date.now());
}

/** Sends a request again, twice at the most, when the service was too busy to take it. Not when it asks for a longer wait than `BUSY_WITHIN_MS` allows. */
export async function repeatBusy<T>(ask: () => Promise<T>): Promise<T> {
  const started = Date.now();
  for (const waitMs of BUSY_WAITS_MS) {
    try {
      return await ask();
    } catch (error) {
      const wait = askedWaitMs(error) ?? waitMs;
      if (!isBusy(error) || Date.now() - started + wait > BUSY_WITHIN_MS) throw error;
      await sleep(wait);
    }
  }
  return ask();
}
