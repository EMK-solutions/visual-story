import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bestSourceKeys, bestUseCaseVersions, readBestSourceKeys } from '../best-versions';
import { galleryRoot } from '../gallery-marks';

const PROJECT = { a: 1, b: [1, 2] };

let root: string;
let v2: string;

async function put(rel: string, text: string): Promise<void> {
  await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await writeFile(path.join(root, rel), text, 'utf8');
}

const pattern = (id: string, useCase: string | null, versions: unknown[]) => ({ id, title: id, group: 'Test', phase: 'MX', useCase, words: 'w.narration.md', versions });
const marks = (best: Record<string, string>) => JSON.stringify({ marks: [], best });

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'best-test-'));
  v2 = await mkdtemp(path.join(os.tmpdir(), 'best-v2-'));
  await put('g/one/pattern.json', JSON.stringify(pattern('GAL-TST-01', 'story-a', [
    { id: 'v1', label: 'v1', style: 'calm', fixture: 'story-a' },
    { id: 'same', label: 'Same as v2', style: 'calm', file: 'same.project.json' },
    { id: 'other', label: 'Differs', style: 'calm', file: 'other.project.json' },
  ])));
  await put('g/one/same.project.json', JSON.stringify(PROJECT, null, 2));
  await put('g/one/other.project.json', JSON.stringify({ ...PROJECT, a: 2 }));
  await writeFile(path.join(v2, 'story-a.project.json'), JSON.stringify(PROJECT));
  await put('g/two/pattern.json', JSON.stringify(pattern('GAL-TST-02', null, [{ id: 'x', label: 'x', style: 'calm', file: 'x.project.json' }])));
  await put('g/two/x.project.json', JSON.stringify(PROJECT));
});

afterEach(async () => {
  await Promise.all([rm(root, { recursive: true, force: true }), rm(v2, { recursive: true, force: true })]);
});

describe('bestSourceKeys', () => {
  it('names a file version by its gallery key and a fixture version by its demo key', async () => {
    await put('marks.json', marks({ 'GAL-TST-01': 'v1', 'GAL-TST-02': 'x' }));
    expect([...(await bestSourceKeys(root))].sort()).toEqual(['demo:story-a', 'gallery:GAL-TST-02/x']);
  });

  it('skips a best id that names no version or no pattern', async () => {
    await put('marks.json', marks({ 'GAL-TST-01': 'gone', 'GAL-NONE-01': 'v1' }));
    expect((await bestSourceKeys(root)).size).toBe(0);
  });

  it('is empty without a marks file', async () => {
    expect((await bestSourceKeys(root)).size).toBe(0);
  });

  it('includes the seven best stories of the real gallery', async () => {
    expect([...(await bestSourceKeys(galleryRoot()))]).toEqual(expect.arrayContaining([
      'demo:gold-warehouse',
      'demo:kl5-02-timeline-history',
      'gallery:GAL-DATA-02/c',
      'gallery:GAL-EMPH-01/c',
      'gallery:GAL-FLOW-01/c',
      'gallery:GAL-STRUCT-01/d-sol',
      'gallery:GAL-UC-22/free-first',
    ]));
  });
});

describe('readBestSourceKeys', () => {
  it('gives the keys and no problem', async () => {
    await put('marks.json', marks({ 'GAL-TST-02': 'x' }));
    const { keys, problem } = await readBestSourceKeys(root);
    expect([...keys]).toEqual(['gallery:GAL-TST-02/x']);
    expect(problem).toBeNull();
  });

  it('gives no keys and a problem for a broken marks file', async () => {
    await put('marks.json', '{');
    const { keys, problem } = await readBestSourceKeys(root);
    expect(keys.size).toBe(0);
    expect(problem).toMatch(/^marks\.json:/);
  });
});

describe('bestUseCaseVersions', () => {
  it('gives v1 for the use case demo as a fixture', async () => {
    await put('marks.json', marks({ 'GAL-TST-01': 'v1' }));
    expect(await bestUseCaseVersions(root, v2)).toEqual({ 'story-a': 'v1' });
  });

  it('gives v2 for a file equal to the v2 project, whatever its spacing', async () => {
    await put('marks.json', marks({ 'GAL-TST-01': 'same' }));
    expect(await bestUseCaseVersions(root, v2)).toEqual({ 'story-a': 'v2' });
  });

  it('gives none for a file that differs, a pattern without a use case, or no marks', async () => {
    await put('marks.json', marks({ 'GAL-TST-01': 'other', 'GAL-TST-02': 'x' }));
    expect(await bestUseCaseVersions(root, v2)).toEqual({});
  });

  it('gives none without a marks file', async () => {
    expect(await bestUseCaseVersions(root, v2)).toEqual({});
  });

  it('gives v1 and v2 of the real gallery', async () => {
    expect(await bestUseCaseVersions()).toMatchObject({ 'kl5-02-timeline-history': 'v1', 'uc-voice-005': 'v2' });
  });
});
