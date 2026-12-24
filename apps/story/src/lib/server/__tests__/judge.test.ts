import { describe, expect, it, vi } from 'vitest';
import { inventedProject } from '../../__tests__/invented-project';
import { judgeStills } from '../../judge-stills';
import { askJudge, judgePrompt, parseJudgeAnswer, visionFor } from '../judge';
import { emptyUsage, ModelError } from '../models/types';
import { FREE_METER, UsageError, type PaidRequest } from '../usage/usage-meter';

const anthropicCreate = vi.hoisted(() => vi.fn());
const openAiCreate = vi.hoisted(() => vi.fn());

vi.mock('@anthropic-ai/sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@anthropic-ai/sdk')>();
  class FakeAnthropic {
    messages = { create: anthropicCreate };
  }
  return { default: Object.assign(FakeAnthropic, actual.default) };
});

vi.mock('openai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('openai')>();
  class FakeOpenAI {
    responses = { create: openAiCreate };
  }
  return { default: Object.assign(FakeOpenAI, actual.default) };
});

const GOOD = { verdict: 'fix', summary: 'Too empty.', issues: [{ still: 'key 2', point: 1, severity: 'major', note: 'Big hole at the bottom.' }] };
const issue = (point: number) => ({ still: 'key 1', point, severity: 'minor', note: 'x' });

describe('judgePrompt', () => {
  const project = inventedProject();
  const prompt = judgePrompt('# Rubric text', project, judgeStills(project));

  it('holds the rubric, the numbered segments and every still label', () => {
    expect(prompt).toContain('# Rubric text');
    expect(prompt).toContain('1. One thing first.');
    expect(prompt).toContain('3. At last the third thing.');
    for (const label of ['key 1', 'interim 1→2', 'key 2', 'key 3']) expect(prompt).toContain(label);
  });

  it('says which segment each key still belongs to', () => {
    expect(prompt).toContain('- key 2 (key): shown while segment 2 is spoken');
    expect(prompt).toContain('- interim 1→2 (interim)');
  });

  it('gives the expected style after the words, only when there is one', () => {
    expect(prompt).not.toContain('## Expected style');
    const styled = judgePrompt('# Rubric text', project, judgeStills(project), 'Dashboard look.');
    expect(styled).toContain('## Expected style\n\nDashboard look.');
    expect(styled.indexOf('## Expected style')).toBeGreaterThan(styled.indexOf('3. At last the third thing.'));
  });
});

describe('parseJudgeAnswer', () => {
  it('accepts a valid answer, also inside a code fence', () => {
    expect(parseJudgeAnswer(JSON.stringify(GOOD))).toEqual({ ok: true, answer: GOOD });
    expect(parseJudgeAnswer(`\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\``).ok).toBe(true);
  });

  it('accepts the six scores and refuses a score outside 1 to 5 or a missing criterion', () => {
    const score = (value: number) => ({ score: value, reason: 'why' });
    const scores = { meaning: score(4), clarity: score(3), style: score(2), layout: score(4), flow: score(3.5), accuracy: score(5) };
    expect(parseJudgeAnswer(JSON.stringify({ ...GOOD, scores })).ok).toBe(true);
    expect(parseJudgeAnswer(JSON.stringify({ ...GOOD, scores: { ...scores, style: score(6) } })).ok).toBe(false);
    const { flow: _flow, ...missing } = scores;
    expect(parseJudgeAnswer(JSON.stringify({ ...GOOD, scores: missing })).ok).toBe(false);
  });

  it('refuses text that is not JSON and a verdict that is not one', () => {
    expect(parseJudgeAnswer('Looks fine to me').ok).toBe(false);
    expect(parseJudgeAnswer(JSON.stringify({ ...GOOD, verdict: 'great' })).ok).toBe(false);
  });

  it('refuses a point outside 1 to 8 and more than 12 issues', () => {
    expect(parseJudgeAnswer(JSON.stringify({ ...GOOD, issues: [issue(9)] })).ok).toBe(false);
    const tooMany = parseJudgeAnswer(JSON.stringify({ ...GOOD, issues: Array.from({ length: 13 }, () => issue(1)) }));
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.problem).toContain('at most 12');
  });
});

describe('askJudge', () => {
  const images = [{ label: 'key 1', pngBase64: 'AAAA' }];

  it('asks once when the first answer is valid', async () => {
    const vision = vi.fn().mockResolvedValue(JSON.stringify(GOOD));
    expect(await askJudge(vision, 'prompt', images)).toEqual(GOOD);
    expect(vision).toHaveBeenCalledTimes(1);
  });

  it('retries once on invalid JSON and names the problem', async () => {
    const vision = vi.fn().mockResolvedValueOnce('not json').mockResolvedValueOnce(JSON.stringify(GOOD));
    expect(await askJudge(vision, 'prompt', images)).toEqual(GOOD);
    expect(vision).toHaveBeenCalledTimes(2);
    expect(vision.mock.calls[1]?.[0]).toContain('not valid');
  });

  it('gives up with a bad-reply error after the retry', async () => {
    const vision = vi.fn().mockResolvedValue('still not json');
    await expect(askJudge(vision, 'prompt', images)).rejects.toMatchObject({ kind: 'bad-reply' });
    expect(vision).toHaveBeenCalledTimes(2);
    expect(new ModelError('bad-reply', 'x')).toBeInstanceOf(Error);
  });
});

describe('visionFor', () => {
  it('counts what Claude read from the cache as part of the input', async () => {
    anthropicCreate.mockResolvedValue({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: 'ok' }],
      usage: { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 50, cache_read_input_tokens: 400 },
    });
    const usage = emptyUsage();
    await visionFor({ provider: 'anthropic', model: 'claude-opus-5-5' }, usage, FREE_METER)('prompt', []);
    expect(usage).toEqual({ calls: 1, inputTokens: 550, outputTokens: 20, cachedInputTokens: 400 });
  });

  it('takes the OpenAI input as it is, the cached part included', async () => {
    openAiCreate.mockResolvedValue({ output_text: 'ok', usage: { input_tokens: 80, output_tokens: 10, input_tokens_details: { cached_tokens: 30 } } });
    const usage = emptyUsage();
    await visionFor({ provider: 'openai', model: 'gpt-6.2-sol' }, usage, FREE_METER)('prompt', []);
    expect(usage).toEqual({ calls: 1, inputTokens: 80, outputTokens: 10, cachedInputTokens: 30 });
  });

  it('counts each answer by itself, also one without text', async () => {
    const operations: { request: PaidRequest; paid: number[] }[] = [];
    const meter = {
      run: <T>(request: PaidRequest, work: (paid: (micros: number) => void) => Promise<T>): Promise<T> => {
        const paid: number[] = [];
        operations.push({ request, paid });
        return work((micros) => paid.push(micros));
      },
    };
    openAiCreate
      .mockResolvedValueOnce({ output_text: 'ok', usage: { input_tokens: 1000, output_tokens: 100 } })
      .mockResolvedValueOnce({ output_text: '', usage: { input_tokens: 2000, output_tokens: 100 } });
    const vision = visionFor({ provider: 'openai', model: 'gpt-6.2-sol' }, emptyUsage(), meter);
    const pictures = [{ label: 'key 1', pngBase64: 'AAAA' }, { label: 'key 2', pngBase64: 'AAAA' }];
    await vision('p'.repeat(2489), pictures);
    await expect(vision('prompt', [])).rejects.toMatchObject({ kind: 'bad-reply' });
    expect(operations.map(({ paid }) => paid)).toEqual([[3000], [5000]]);
    // (1,000 tokens of text + 2 pictures of 5,000) × 2 × 1.25 + 8,000 × 10
    expect(operations[0].request).toEqual({ feature: 'model', mostMicros: 107_500, details: { provider: 'openai', model: 'gpt-6.2-sol' } });
  });

  it('sends no picture when the meter refuses', async () => {
    openAiCreate.mockClear();
    const limit = new UsageError('limit', 'You have 5 left.');
    await expect(visionFor({ provider: 'openai', model: 'gpt-6.2-sol' }, emptyUsage(), { run: () => Promise.reject(limit) })('prompt', [])).rejects.toBe(limit);
    expect(openAiCreate).not.toHaveBeenCalled();
  });
});
