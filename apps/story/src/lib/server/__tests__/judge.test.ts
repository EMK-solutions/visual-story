import { describe, expect, it, vi } from 'vitest';
import { inventedProject } from '../../__tests__/invented-project';
import { judgeStills } from '../../judge-stills';
import { askJudge, judgePrompt, parseJudgeAnswer } from '../judge';
import { ModelError } from '../models/types';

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
});

describe('parseJudgeAnswer', () => {
  it('accepts a valid answer, also inside a code fence', () => {
    expect(parseJudgeAnswer(JSON.stringify(GOOD))).toEqual({ ok: true, answer: GOOD });
    expect(parseJudgeAnswer(`\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\``).ok).toBe(true);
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
