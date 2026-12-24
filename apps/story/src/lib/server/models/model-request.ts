/** How the server waits for a model. One operation of the meter must end before its reservation does (ADR-021). */

/** The longest known run took 6 minutes in several answers. An OpenAI answer can be two requests, so both take 20 minutes at most. */
export const MODEL_WAIT_MS = 600_000;

/** For the clients of the providers. They never repeat a request by themselves: after a timeout the first one may still be answered, and paid. */
export const MODEL_CLIENT = { timeout: MODEL_WAIT_MS, maxRetries: 0 } as const;

export const NO_ANSWER_IN_TIME = 'The model did not answer in time. Try again.';

const RATE_LIMIT = 429;
const FIRST_SERVER_ERROR = 500;
const BUSY_WAITS_MS = [1000, 4000];
/** A service that is busy says so at once. Later than this, the request is not repeated. */
export const BUSY_WITHIN_MS = 60_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The service itself refused the request, so it made no answer. An error without a status can be an answer that got lost. */
function isBusy(error: unknown): boolean {
  const status = error instanceof Error ? (error as { status?: unknown }).status : undefined;
  return typeof status === 'number' && (status === RATE_LIMIT || status >= FIRST_SERVER_ERROR);
}

/** Sends a request again, twice at the most, when the service was too busy to take it. */
export async function repeatBusy<T>(ask: () => Promise<T>): Promise<T> {
  const started = Date.now();
  for (const waitMs of BUSY_WAITS_MS) {
    try {
      return await ask();
    } catch (error) {
      if (!isBusy(error) || Date.now() - started > BUSY_WITHIN_MS) throw error;
      await sleep(waitMs);
    }
  }
  return ask();
}
