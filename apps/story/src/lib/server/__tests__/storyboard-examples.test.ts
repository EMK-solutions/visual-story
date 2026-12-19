import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listExamples, readExample } from '../storyboard-examples';

describe('examples on the real gallery/business', () => {
  it('lists the planning board first, then the rest by title', async () => {
    const examples = await listExamples();
    const ids = examples.map((example) => example.id);
    expect(ids).toEqual(expect.arrayContaining(['monthly-planning-board', 'budget-vs-actual']));
    expect(examples[0]).toEqual({ id: 'monthly-planning-board', title: 'Monthly review and planning board', hasScenes: true });
    const rest = examples.slice(1);
    expect(rest.every((example) => !example.hasScenes && example.title !== '')).toBe(true);
    expect(rest.map((example) => example.title)).toEqual([...rest.map((example) => example.title)].sort((a, b) => a.localeCompare(b)));
  });

  it('reads the scenes file, or the words with LF line ends', async () => {
    const board = await readExample('monthly-planning-board');
    expect(board?.text.startsWith('# October: planned against done')).toBe(true);
    expect(board?.text).not.toContain('\r');
    const budget = await readExample('budget-vs-actual');
    const words = await readFile(path.join(process.cwd(), 'gallery', 'business', 'budget-vs-actual', 'words.narration.md'), 'utf8');
    expect(budget?.text).toBe(words.replace(/\r\n/g, '\n'));
  });

  it('gives null for ids that are not examples', async () => {
    for (const id of ['../x', 'A', '', 'nope']) expect(await readExample(id)).toBeNull();
  });
});

describe('examples in a temp folder', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'examples-'));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  const pattern = { id: 'GAL-TEST-01', title: 'T', group: 'Test', phase: 'MX', useCase: null, words: 'words.narration.md', versions: [] };
  const make = async (id: string, files: Record<string, string>) => {
    await mkdir(path.join(root, id), { recursive: true });
    for (const [name, text] of Object.entries(files)) await writeFile(path.join(root, id, name), text);
  };

  it('leaves out folders without a pattern, with broken JSON or without the words file', async () => {
    await make('good', { 'pattern.json': JSON.stringify(pattern), 'words.narration.md': 'Hello.' });
    await make('no-pattern', { 'words.narration.md': 'Hello.' });
    await make('broken', { 'pattern.json': '{nope', 'words.narration.md': 'Hello.' });
    await make('no-words', { 'pattern.json': JSON.stringify(pattern) });
    expect(await listExamples(root)).toEqual([{ id: 'good', title: 'T', hasScenes: false }]);
    expect(await readExample('broken', root)).toBeNull();
  });

  it('gives no examples without a root', async () => {
    expect(await listExamples(path.join(root, 'missing'))).toEqual([]);
  });
});
