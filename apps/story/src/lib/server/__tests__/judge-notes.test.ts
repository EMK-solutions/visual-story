import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { latestJudgement } from '../judge-notes';

let root: string;
const answer = (summary: string) => ({ model: 'm-1', answer: { verdict: 'fix', summary, issues: [{ still: 'key 1', point: 2, severity: 'major', note: 'n' }] } });
async function put(stamp: string, body: unknown) {
  const dir = path.join(root, stamp, 'GAL-AAA-01', 'a');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'judge.json'), typeof body === 'string' ? body : JSON.stringify(body));
}

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'judge-notes-'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('latestJudgement', () => {
  it('takes the latest run that has the version', async () => {
    await put('2026-12-15T10-00-00.000Z', answer('old'));
    await put('2026-12-15T13-28-32.557Z', answer('new'));
    await mkdir(path.join(root, '2026-12-15T14-00-00.000Z', 'GAL-BBB-01', 'a'), { recursive: true });
    const found = await latestJudgement('GAL-AAA-01', 'a', root);
    expect(found?.summary).toBe('new');
    expect(found?.model).toBe('m-1');
    expect(found?.at).toBe('2026-12-15T13:28:32.557Z');
  });

  it('skips an invalid file and uses the run before', async () => {
    await put('2026-12-15T10-00-00.000Z', answer('valid'));
    await put('2026-12-15T11-00-00.000Z', '{ not json');
    await put('2026-12-15T12-00-00.000Z', { model: 'x', answer: { verdict: 'great', summary: '', issues: [] } });
    expect((await latestJudgement('GAL-AAA-01', 'a', root))?.summary).toBe('valid');
  });

  it('returns null when there is none', async () => {
    expect(await latestJudgement('GAL-AAA-01', 'a', root)).toBeNull();
    expect(await latestJudgement('GAL-AAA-01', 'a', path.join(root, 'missing'))).toBeNull();
  });
});
