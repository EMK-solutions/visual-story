import { runLineSchema, type RunAnswer, type RunLine } from '@/lib/run-lines';
import { failedRunWords } from '@/lib/storyboard-estimate';

/** Reads a run of the Storyboard studio that comes as lines (`lib/run-lines.ts`). */

export const RUN_LOST =
  'The connection to the app was lost during the run. A new version may still come. Wait a few minutes, then reload the page to see it, before you change anything or start again.';
export const RUN_NOT_READ = 'The answer of the run could not be read.';

/** The complete lines of the stream, without the empty ones. Throws RUN_LOST when reading fails; half a line at the end is dropped. */
async function* textLines(reader: ReadableStreamDefaultReader<Uint8Array>): AsyncGenerator<string, void, undefined> {
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const chunk = await reader.read().catch(() => {
      throw new Error(RUN_LOST);
    });
    if (chunk.done) return;
    // A character may be split over two chunks.
    const parts = (rest + decoder.decode(chunk.value, { stream: true })).split('\n');
    rest = parts.pop() ?? '';
    yield* parts.filter((part) => part.trim() !== '');
  }
}

function lineOf(text: string): RunLine {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(RUN_NOT_READ);
  }
  const line = runLineSchema.safeParse(value);
  if (!line.success) throw new Error(RUN_NOT_READ);
  return line.data;
}

/** The text of an `error` line, with what the run cost when it paid for an answer. */
function errorText({ error, costUsd }: Extract<RunLine, { type: 'error' }>): string {
  return failedRunWords(error, costUsd);
}

/** Every line of a run in order, an `error` line too. Throws RUN_LOST when reading fails, RUN_NOT_READ at a line that is none; stops reading when the caller does. */
export async function* runLines(body: ReadableStream<Uint8Array>): AsyncGenerator<RunLine, void, undefined> {
  const reader = body.getReader();
  try {
    for await (const text of textLines(reader)) yield lineOf(text);
  } finally {
    // Nothing more is read; a failing cancel changes nothing.
    void reader.cancel().catch(() => undefined);
  }
}

/** The result of a run's lines, unchecked. Throws the text of an `error` line (`errorText`), RUN_LOST when the lines stop before the result. */
export async function readRun(body: ReadableStream<Uint8Array>, onAnswer: (answer: RunAnswer) => void): Promise<unknown> {
  for await (const line of runLines(body)) {
    if (line.type === 'result') return line.result;
    if (line.type === 'error') throw new Error(errorText(line));
    if (line.type === 'answer') onAnswer({ number: line.number, most: line.most, faults: line.faults });
  }
  throw new Error(RUN_LOST);
}
