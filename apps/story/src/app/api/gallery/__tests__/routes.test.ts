import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getList } from '../route';
import { POST as postMarks } from '../marks/route';
import { DELETE as deleteVersion, GET as getVersion } from '../version/route';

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
const WORDS = 'Every morning, our warehouse in Basel sends out about 900 parcels.\n';
const PATTERN = {
  id: 'GAL-TST-01',
  title: 'Test',
  group: 'Test',
  phase: 'G0',
  useCase: null,
  words: 'w.narration.md',
  versions: [
    { id: 'a', label: 'Spec', style: 'calm', file: 'a.spec.md' },
    { id: 'b', label: 'Broken', style: 'calm', file: 'b.spec.md' },
  ],
};

let root: string;
let backups: string;
const url = (p: string) => `http://localhost/api/gallery${p}`;
const post = (body: unknown) => postMarks(new NextRequest(url('/marks'), { method: 'POST', body: JSON.stringify(body) }));
const version = (query: string) => getVersion(new NextRequest(url(`/version${query}`)));

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'gallery-routes-'));
  backups = `${root}-backups`;
  const dir = path.join(root, 'test', 'one');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'pattern.json'), JSON.stringify(PATTERN));
  await writeFile(path.join(dir, 'w.narration.md'), WORDS);
  await writeFile(path.join(dir, 'a.spec.md'), SPEC);
  await writeFile(path.join(dir, 'b.spec.md'), 'not a spec');
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('GALLERY_ROOT', root);
  vi.stubEnv('GALLERY_BACKUP_DIR', backups);
  vi.stubEnv('GALLERY_DELETED_DIR', path.join(backups, 'deleted'));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
  await rm(backups, { recursive: true, force: true });
});

describe('GET /api/gallery', () => {
  it('lists the patterns, the marks and the problems', async () => {
    const body = await (await getList()).json();
    expect(body.patterns).toHaveLength(1);
    expect(body.patterns[0].versions.map((v: { ok: boolean }) => v.ok)).toEqual([true, false]);
    expect(body.marks).toEqual({ marks: [], best: {} });
    expect(body.problems).toEqual([]);
  });

  it('answers 404 outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await getList()).status).toBe(404);
  });
});

describe('GET /api/gallery/version', () => {
  it('answers the project and its counts', async () => {
    const response = await version('?pattern=GAL-TST-01&version=a');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.project.story.snapshots.length).toBeGreaterThan(0);
    expect(body.counts).toMatchObject({ keyStills: 1, wordsMatch: true });
  });

  it('answers 400, 404 and 422', async () => {
    expect((await version('?pattern=GAL-TST-01')).status).toBe(400);
    expect((await version('?pattern=GAL-TST-99&version=a')).status).toBe(404);
    expect((await version('?pattern=GAL-TST-01&version=zz')).status).toBe(404);
    const broken = await version('?pattern=GAL-TST-01&version=b');
    expect(broken.status).toBe(422);
    const body = await broken.json();
    expect(typeof body.error).toBe('string');
    expect(body.issues.length).toBeGreaterThan(0);
  });
});

describe('POST /api/gallery/marks', () => {
  it('sets a mark and the best version, keeps a backup, and clears a mark', async () => {
    const first = await post({ patternId: 'GAL-TST-01', versionId: 'a', verdict: 'good', note: 'Fine' });
    expect(first.status).toBe(200);
    expect((await first.json()).marks.marks[0]).toMatchObject({ versionId: 'a', verdict: 'good', note: 'Fine' });
    const second = await post({ patternId: 'GAL-TST-01', best: 'a' });
    expect((await second.json()).marks.best).toEqual({ 'GAL-TST-01': 'a' });
    expect((await readdir(backups)).length).toBe(1);
    const cleared = await (await post({ patternId: 'GAL-TST-01', versionId: 'a', verdict: null })).json();
    expect(cleared.marks.marks).toEqual([]);
    expect(JSON.parse(await readFile(path.join(root, 'marks.json'), 'utf8')).best).toEqual({ 'GAL-TST-01': 'a' });
  });

  it('answers 400 for a bad body and 404 for an unknown pattern or version', async () => {
    expect((await post({ nonsense: true })).status).toBe(400);
    expect((await post({ patternId: 'GAL-TST-99', versionId: 'a', verdict: 'good' })).status).toBe(404);
    expect((await post({ patternId: 'GAL-TST-01', versionId: 'q', verdict: 'good' })).status).toBe(404);
    expect((await post({ patternId: 'GAL-TST-01', best: 'q' })).status).toBe(404);
  });

  it('answers 500 with a plain message when the file cannot be written', async () => {
    await mkdir(path.join(root, 'marks.json'));
    const response = await post({ patternId: 'GAL-TST-01', versionId: 'a', verdict: 'good' });
    expect(response.status).toBe(500);
    expect(typeof (await response.json()).error).toBe('string');
  });
});

describe('DELETE /api/gallery/version', () => {
  const remove = (query: string) => deleteVersion(new NextRequest(url(`/version${query}`), { method: 'DELETE' }));
  const dir = () => path.join(root, 'test', 'one');

  it('takes the version out of pattern.json and the marks, and keeps its file and entry aside', async () => {
    await post({ patternId: 'GAL-TST-01', versionId: 'b', verdict: 'bad', note: 'old' });
    await post({ patternId: 'GAL-TST-01', best: 'b' });
    const response = await remove('?pattern=GAL-TST-01&version=b');
    expect(response.status).toBe(200);
    const { marks } = (await response.json()) as { marks: { marks: unknown[]; best: Record<string, string> } };
    expect(marks).toEqual({ marks: [], best: {} });
    const pattern = JSON.parse(await readFile(path.join(dir(), 'pattern.json'), 'utf8')) as { versions: Array<{ id: string }> };
    expect(pattern.versions.map((each) => each.id)).toEqual(['a']);
    expect(await readdir(dir())).not.toContain('b.spec.md');
    const [stamp] = await readdir(path.join(backups, 'deleted'));
    const kept = path.join(backups, 'deleted', stamp ?? '', 'test', 'one');
    expect((await readdir(kept)).sort()).toEqual(['b.spec.md', 'version.json']);
  });

  it('keeps the last version of a pattern, and answers 404 for an unknown one', async () => {
    expect((await remove('?pattern=GAL-TST-01&version=a')).status).toBe(200);
    const last = await remove('?pattern=GAL-TST-01&version=b');
    expect(last.status).toBe(409);
    expect(await readdir(dir())).toContain('b.spec.md');
    expect((await remove('?pattern=GAL-TST-01&version=a')).status).toBe(404);
  });
});
