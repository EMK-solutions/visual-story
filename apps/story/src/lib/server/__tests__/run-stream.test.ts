import { describe, expect, it, vi } from 'vitest';
import { runLineSchema, type RunLine } from '@/lib/run-lines';
import type { OnRound, RoundReport } from '../agent-rounds';
import { streamRun } from '../run-stream';

const report = (...faults: string[]): RoundReport => ({ seconds: 1, answerChars: 10, faults });
const linesOf = async (response: Response): Promise<RunLine[]> => {
  const text = await response.text();
  expect(text.endsWith('\n')).toBe(true);
  return text
    .slice(0, -1)
    .split('\n')
    .map((line) => runLineSchema.parse(JSON.parse(line)));
};

describe('streamRun', () => {
  it('gives the lines of a run with two rounds and its result', async () => {
    const response = streamRun(async (onRound) => {
      onRound(report('a', 'b'), 1);
      onRound(report(), 2);
      return Response.json({ ok: true, words: 'Grüße\nzwei' });
    });
    expect(await linesOf(response)).toEqual([
      { type: 'start' },
      { type: 'answer', number: 1, most: 3, faults: 2 },
      { type: 'answer', number: 2, most: 3, faults: 0 },
      { type: 'result', result: { ok: true, words: 'Grüße\nzwei' } },
    ]);
  });

  it('answers 200 with the headers of lines, also for a run that fails', async () => {
    const response = streamRun(async () => Response.json({ error: 'Full.' }, { status: 409 }));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-store, no-transform');
    expect(await linesOf(response)).toEqual([{ type: 'start' }, { type: 'error', status: 409, error: 'Full.' }]);
  });

  it('gives a fixed sentence for a rejected run, not the reason', async () => {
    const response = streamRun(() => Promise.reject(new Error('EPERM: C:/secret')));
    expect(await linesOf(response)).toEqual([{ type: 'start' }, { type: 'error', status: 500, error: 'The storyboard could not be made.' }]);
  });

  it('lets the run go on to its end when the page goes away', async () => {
    let goOn = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      goOn = resolve;
    });
    const ended = vi.fn();
    const run = async (onRound: OnRound): Promise<Response> => {
      await held;
      expect(() => onRound(report('a'), 1)).not.toThrow();
      ended();
      return Response.json({ ok: true });
    };
    const reader = streamRun(run).body?.getReader();
    const first = await reader?.read();
    expect(new TextDecoder().decode(first?.value)).toBe('{"type":"start"}\n');
    await reader?.cancel();
    goOn();
    await vi.waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
    // An unhandled rejection after this would fail the test run.
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
