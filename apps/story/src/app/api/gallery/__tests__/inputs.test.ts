import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GalleryList } from '@/lib/gallery-types';
import { GET as getList } from '../route';
import { GET as getPrompt } from '../prompt/route';
import { DELETE as deleteVersion } from '../version/route';

const SPEC = `# Parcels
Style: calm · Length: 10 s

## One
### Key snapshot: parcels
- layout: center
- items: 900 parcels
- say: Every morning, our warehouse in Basel sends out about 900 parcels.
`;
const INPUT = {
  schema: 1,
  made: 'model',
  format: 'v3',
  script: { segments: ['Every morning, our warehouse in Basel sends out about 900 parcels.'] },
  guide: { core: 'mixed/v3/core.md', version: 'abc12345', params: [{ name: 'pace', preset: 'calm' }], notes: [] },
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
};
const PROMPT = { guideVersion: 'abc12345', system: 'The guide.', user: 'The script.' };
const PATTERN = {
  id: 'GAL-TST-01',
  title: 'Test',
  group: 'Test',
  phase: 'G0',
  useCase: null,
  words: 'w.narration.md',
  versions: [
    { id: 'a', label: 'A', style: 'calm', file: 'a.spec.md', input: 'a.input.json', prompt: 'a.prompt.json' },
    { id: 'b', label: 'B', style: 'calm', file: 'b.spec.md' },
  ],
};

let root: string;
const dir = () => path.join(root, 'test', 'one');
const url = (p: string) => new NextRequest(`http://localhost/api/gallery${p}`);

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'gallery-inputs-'));
  await mkdir(dir(), { recursive: true });
  await writeFile(path.join(dir(), 'pattern.json'), JSON.stringify(PATTERN));
  await writeFile(path.join(dir(), 'w.narration.md'), INPUT.script.segments[0] ?? '');
  for (const name of ['a.spec.md', 'b.spec.md']) await writeFile(path.join(dir(), name), SPEC);
  await writeFile(path.join(dir(), 'a.input.json'), JSON.stringify(INPUT));
  await writeFile(path.join(dir(), 'a.prompt.json'), JSON.stringify(PROMPT));
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('GALLERY_ROOT', root);
  vi.stubEnv('GALLERY_BACKUP_DIR', `${root}-backups`);
  vi.stubEnv('GALLERY_DELETED_DIR', path.join(`${root}-backups`, 'deleted'));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
  await rm(`${root}-backups`, { recursive: true, force: true });
});

describe('what a version was made from', () => {
  it('lists the record with its version, and says whether a prompt is kept', async () => {
    const list = (await (await getList()).json()) as GalleryList;
    const [a, b] = list.patterns[0]?.versions ?? [];
    expect(a?.input?.model?.label).toBe('GPT-6.2 Sol');
    expect(a?.hasPrompt).toBe(true);
    expect(b?.input).toBeUndefined();
    expect(b?.hasPrompt).toBeUndefined();
  });

  it('serves the prompt, and 404 when none is kept', async () => {
    const kept = await getPrompt(url('/prompt?pattern=GAL-TST-01&version=a'));
    expect(await kept.json()).toEqual(PROMPT);
    expect((await getPrompt(url('/prompt?pattern=GAL-TST-01&version=b'))).status).toBe(404);
    expect((await getPrompt(url('/prompt?pattern=GAL-TST-01'))).status).toBe(400);
  });

  it('keeps the record and the prompt aside with a deleted version', async () => {
    expect((await deleteVersion(new NextRequest('http://localhost/api/gallery/version?pattern=GAL-TST-01&version=a', { method: 'DELETE' }))).status).toBe(200);
    expect(await readdir(dir())).not.toContain('a.input.json');
    const [stamp] = await readdir(path.join(`${root}-backups`, 'deleted'));
    const kept = await readdir(path.join(`${root}-backups`, 'deleted', stamp ?? '', 'test', 'one'));
    expect(kept.sort()).toEqual(['a.input.json', 'a.prompt.json', 'a.spec.md', 'version.json']);
  });
});
