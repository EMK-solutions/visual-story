import { describe, expect, it, vi } from 'vitest';
import { RUN_LOST, readRun, runLines } from '../read-run';

const NOT_READ = 'The answer of the run could not be read.';
const START = '{"type":"start"}\n';
const ANSWER = '{"type":"answer","number":1,"most":3,"faults":2}\n';
const RESULT = '{"type":"result","result":{"text":"Tür – fertig ✓"}}\n';
const VALUE = { text: 'Tür – fertig ✓' };
const FIRST = { number: 1, most: 3, faults: 2 };

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

/** A stream with these chunks, then left open, closed or broken. */
function streamOf(chunks: readonly Uint8Array[], end: 'close' | 'open' | 'error' = 'close') {
  const cancel = vi.fn();
  let next = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[next++];
      if (chunk !== undefined) return controller.enqueue(chunk);
      if (end === 'close') controller.close();
      if (end === 'error') controller.error(new TypeError('network error'));
      return undefined;
    },
    cancel,
  });
  return { body, cancel };
}

async function read(chunks: readonly Uint8Array[], end?: 'close' | 'open' | 'error') {
  const onAnswer = vi.fn();
  const { body, cancel } = streamOf(chunks, end);
  const result = await readRun(body, onAnswer).catch((error: unknown) => error);
  return { result, answers: onAnswer.mock.calls.map(([answer]) => answer as unknown), cancel };
}

describe('readRun: how the lines are cut', () => {
  const all = bytes(START + ANSWER + RESULT);

  it.each([
    ['all lines in one chunk', [all]],
    ['a line split over two chunks', [all.slice(0, 30), all.slice(30)]],
    ['every byte its own chunk', Array.from(all, (byte) => Uint8Array.of(byte))],
    ['empty lines between them', [bytes(`${START}\n${ANSWER}\n\n${RESULT}`)]],
  ])('reads %s', async (_name, chunks) => {
    const { result, answers } = await read(chunks);
    expect(result).toEqual(VALUE);
    expect(answers).toEqual([FIRST]);
  });

  it('returns at the result though the stream stays open, and cancels it', async () => {
    const { result, cancel } = await read([all], 'open');
    expect(result).toEqual(VALUE);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('ignores a cancel that fails', async () => {
    const { body, cancel } = streamOf([all], 'open');
    cancel.mockRejectedValue(new Error('no'));
    expect(await readRun(body, () => undefined)).toEqual(VALUE);
  });
});

describe('runLines', () => {
  it('gives every line in order, the error line too', async () => {
    const error = '{"type":"error","status":502,"error":"The model did not answer.","costUsd":0.1}\n';
    const { body, cancel } = streamOf([bytes(START + ANSWER), bytes(error)], 'open');
    const lines = [];
    for await (const line of runLines(body)) {
      lines.push(line);
      if (line.type === 'error') break;
    }
    expect(lines).toEqual([{ type: 'start' }, { type: 'answer', ...FIRST }, { type: 'error', status: 502, error: 'The model did not answer.', costUsd: 0.1 }]);
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe('readRun: a run without a result', () => {
  it.each([
    ['ends after an answer', [bytes(START + ANSWER)], 'close'],
    ['ends in the middle of a line', [bytes(START + ANSWER + RESULT.slice(0, 20))], 'close'],
    ['breaks', [bytes(START + ANSWER)], 'error'],
  ] as const)('says the connection was lost when the stream %s', async (_name, chunks, end) => {
    const { result, answers } = await read(chunks, end);
    expect(result).toEqual(new Error(RUN_LOST));
    expect(answers).toEqual([FIRST]);
  });

  it.each([
    ['0.1234', 'The model did not answer. This run cost $0.12.'],
    ['0.001', 'The model did not answer. This run cost under $0.01.'],
    ['0', 'The model did not answer.'],
    ['null', 'The model did not answer.'],
  ])('says what a failed run cost: %s', async (costUsd, message) => {
    const { result } = await read([bytes(`${START}{"type":"error","status":502,"error":"The model did not answer.","costUsd":${costUsd}}\n`)]);
    expect(result).toEqual(new Error(message));
  });

  it('throws the text of an error line', async () => {
    const { result } = await read([bytes(`${START}{"type":"error","status":502,"error":"The model did not answer."}\n`)]);
    expect(result).toEqual(new Error('The model did not answer.'));
  });

  it.each([
    ['is no JSON', 'nope\n'],
    ['has an unknown type', '{"type":"other"}\n'],
  ])('says the answer could not be read when a line %s', async (_name, line) => {
    const { result } = await read([bytes(START + line + RESULT)]);
    expect(result).toEqual(new Error(NOT_READ));
  });
});
