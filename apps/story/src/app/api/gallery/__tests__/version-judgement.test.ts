import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getVersion } from '../version/route';

const SPEC = `# Parcels
Length: 8 s

## Basel warehouse
### Key snapshot: Morning parcels
- layout: center
- items: ≈900 — Parcels every morning
- look: stat
- size: hero
- say: Every morning, our warehouse in Basel sends out about 900 parcels.
`;
const PATTERN = {
  id: 'GAL-TST-01',
  title: 'Test',
  group: 'Test',
  phase: 'G0',
  useCase: null,
  words: 'w.narration.md',
  versions: [{ id: 'a', label: 'Spec', style: 'calm', file: 'a.spec.md' }],
};

let root: string;
let judgeRoot: string;
const get = () => getVersion(new NextRequest('http://localhost/api/gallery/version?pattern=GAL-TST-01&version=a'));

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'gallery-judgement-'));
  judgeRoot = `${root}-judge`;
  const dir = path.join(root, 'test', 'one');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'pattern.json'), JSON.stringify(PATTERN));
  await writeFile(path.join(dir, 'w.narration.md'), 'Every morning, our warehouse in Basel sends out about 900 parcels.\n');
  await writeFile(path.join(dir, 'a.spec.md'), SPEC);
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('GALLERY_ROOT', root);
  vi.stubEnv('JUDGE_NOTES_ROOT', judgeRoot);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
  await rm(judgeRoot, { recursive: true, force: true });
});

describe('GET /api/gallery/version judgement', () => {
  it('leaves the field out when nothing was judged', async () => {
    const body = await (await get()).json();
    expect(body.judgement).toBeUndefined();
  });

  it('adds the latest judgement', async () => {
    const dir = path.join(judgeRoot, '2026-12-15T13-28-32.557Z', 'GAL-TST-01', 'a');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'judge.json'), JSON.stringify({ model: 'm-1', answer: { verdict: 'good', summary: 'Clear.', issues: [] } }));
    const body = await (await get()).json();
    expect(body.judgement).toMatchObject({ verdict: 'good', summary: 'Clear.', model: 'm-1', at: '2026-12-15T13:28:32.557Z' });
  });
});
