import { RUN_LINES_TYPE, type RunLine } from '@/lib/run-lines';
import { MAX_ROUNDS, type OnRound } from './agent-rounds';

/** The response of a run as lines (SU P3), so the page can show each checked answer while the run goes on. */

const RUN_ERROR = 'The storyboard could not be made.';

const errorTextOf = (body: unknown): string =>
  typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : RUN_ERROR;

/** What a failed run has cost (`withCost` of the route); nothing when it paid for no answer. */
const costIn = (body: unknown): { costUsd?: number | null } =>
  typeof body === 'object' && body !== null && 'costUsd' in body && (typeof body.costUsd === 'number' || body.costUsd === null) ? { costUsd: body.costUsd } : {};

/** The last line of a run: its result, or its error with the status the plain response has. */
async function lastLine(run: (onRound: OnRound) => Promise<Response>, onRound: OnRound): Promise<RunLine> {
  try {
    const response = await run(onRound);
    const body: unknown = await response.json();
    return response.ok ? { type: 'result', result: body } : { type: 'error', status: response.status, error: errorTextOf(body), ...costIn(body) };
  } catch {
    // The reason stays in the server.
    return { type: 'error', status: 500, error: RUN_ERROR };
  }
}

/** The run as lines. It is not stopped when the page goes away. */
export function streamRun(run: (onRound: OnRound) => Promise<Response>): Response {
  const encoder = new TextEncoder();
  let isClosed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      /** Writes to the stream while it is open; a stream that refuses counts as closed. */
      const whileOpen = (write: () => void): void => {
        if (isClosed) return;
        try {
          write();
        } catch {
          isClosed = true;
        }
      };
      const send = (line: RunLine): void => whileOpen(() => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)));
      // At once: the headers go out only with the first bytes.
      send({ type: 'start' });
      const onRound: OnRound = (report, round) => send({ type: 'answer', number: round, most: MAX_ROUNDS, faults: report.faults.length });
      // Not awaited: the stream is read while the run goes on. `lastLine` never rejects.
      void lastLine(run, onRound).then((line) => {
        send(line);
        whileOpen(() => controller.close());
      });
    },
    cancel() {
      isClosed = true;
    },
  });
  return new Response(stream, { headers: { 'content-type': `${RUN_LINES_TYPE}; charset=utf-8`, 'cache-control': 'no-store, no-transform' } });
}
