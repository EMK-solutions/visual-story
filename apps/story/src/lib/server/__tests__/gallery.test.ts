import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Staging } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { galleryPatternSchema, galleryVersionSchema, type MarksFile } from '@/lib/gallery-types';
import { compileVersion, findPatterns, findVersion, listPatterns, v3AnswerPath, versionCounts } from '../gallery';
import { applyMarkChange, readMarks, writeMarks } from '../gallery-marks';

const SPEC = `# Parcels
Length: 12 s

## Basel warehouse
### Key snapshot: Morning parcels
- layout: center
- items: ≈900 — Parcels every morning
- look: stat
- size: hero
- say: Every morning, our warehouse in Basel sends out about 900 parcels.
### Key snapshot: Packing and finding
- layout: row
- items: 2 hours — Packing parcels, 5 hours — Finding the right items
- look: stat
- say:
  - Packing them takes two hours.
  - Finding the right items takes five.
`;
const SPEC_WORDS = 'Every morning, our warehouse in Basel sends out about 900 parcels.\nPacking them takes two hours.\nFinding the right items takes five.\n';

const SCRIPT = {
  id: 'tilt',
  title: 'Tilt',
  intent: 'Into France',
  elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR', 'DE', 'ES'] } }],
  start: { show: ['europe'], line: 'These are our markets in Western Europe.', title: 'Western Europe' },
  scenes: [{ title: 'Into France', steps: [{ verb: 'zoom', into: 'europe-fr', line: "Let's go to France.", title: 'France' }] }],
};
const SCRIPT_WORDS = "These are our markets in Western Europe. Let's go to France.\n";

const pattern = (id: string, phase: string, words: string, versions: unknown[]) => ({ id, title: `Pattern ${id}`, group: 'Test', phase, useCase: null, words, versions });

let root: string;
let backups: string;

async function put(rel: string, text: string): Promise<void> {
  await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await writeFile(path.join(root, rel), text, 'utf8');
}

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'gallery-test-'));
  backups = path.join(root, '..', `${path.basename(root)}-backups`);
  await put('one/first/pattern.json', JSON.stringify(pattern('GAL-TST-02', 'G1', 'w.narration.md', [
    { id: 'a', label: 'Spec', style: 'calm', file: 'a.spec.md' },
    { id: 'b', label: 'Missing', style: 'guided', file: 'gone.spec.md' },
  ])));
  await put('one/first/w.narration.md', SPEC_WORDS);
  await put('one/first/a.spec.md', SPEC);
  await put('two/second/pattern.json', JSON.stringify(pattern('GAL-TST-01', 'G0', 'w.narration.md', [{ id: 'a', label: 'Script', style: 'calm', file: 'a.script.json' }])));
  await put('two/second/w.narration.md', SCRIPT_WORDS);
  await put('two/second/a.script.json', JSON.stringify(SCRIPT));
  await put('two/broken/pattern.json', '{ not json');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(backups, { recursive: true, force: true });
});

describe('listPatterns', () => {
  it('sorts by phase then id, tells which versions compile, and reports a broken file without hiding the others', async () => {
    const { patterns, problems } = await listPatterns(root);
    expect(patterns.map((p) => p.id)).toEqual(['GAL-TST-01', 'GAL-TST-02']);
    expect(patterns[1]?.words).toBe(SPEC_WORDS);
    expect(patterns[0]?.versions[0]).toMatchObject({ id: 'a', ok: true, issues: [] });
    expect(patterns[1]?.versions.map((v) => v.ok)).toEqual([true, false]);
    expect(patterns[1]?.versions[1]?.issues.length).toBeGreaterThan(0);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('two/broken');
  });

  it("gives each pattern its section: its own, else its group's, else Patterns", async () => {
    await put('three/third/pattern.json', JSON.stringify({ ...pattern('GAL-TST-03', 'G0', 'w.narration.md', []), group: 'Business', section: 'from-scenes' }));
    await put('three/third/w.narration.md', 'Words.\n');
    await put('four/fourth/pattern.json', JSON.stringify({ ...pattern('GAL-TST-04', 'G0', 'w.narration.md', []), group: 'Cinematic' }));
    await put('four/fourth/w.narration.md', 'Words.\n');
    const { patterns } = await listPatterns(root);
    const sectionOf = (id: string) => patterns.find((one) => one.id === id)?.section;
    expect(sectionOf('GAL-TST-01')).toBe('patterns');
    expect(sectionOf('GAL-TST-03')).toBe('from-scenes');
    expect(sectionOf('GAL-TST-04')).toBe('combined');
  });

  it('lists a pattern.json with an unknown section as a problem', async () => {
    await put('five/fifth/pattern.json', JSON.stringify({ ...pattern('GAL-TST-05', 'G0', 'w.narration.md', []), section: 'scenes' }));
    await put('five/fifth/w.narration.md', 'Words.\n');
    const { entries, problems } = await findPatterns(root);
    expect(problems.some((line) => line.startsWith('five/fifth:') && line.includes('section'))).toBe(true);
    expect(entries.some((entry) => entry.pattern.id === 'GAL-TST-05')).toBe(false);
  });
});

describe('a gallery pattern', () => {
  const minimal = { id: 'GAL-TST-01', title: 't', group: 'Test', phase: 'MX', useCase: null, words: 'w.narration.md', versions: [] };

  it('may name one of the six sections, by id', () => {
    expect(galleryPatternSchema.safeParse(minimal).success).toBe(true);
    expect(galleryPatternSchema.safeParse({ ...minimal, section: 'from-scenes' }).success).toBe(true);
    for (const section of ['scenes', 'Static-slide presets', '']) expect(galleryPatternSchema.safeParse({ ...minimal, section }).success, section).toBe(false);
  });
});

describe('compileVersion and versionCounts', () => {
  it('compiles a spec, a script and a fixture, and refuses a path in a file name', async () => {
    for (const [id, vid] of [['GAL-TST-02', 'a'], ['GAL-TST-01', 'a']] as const) {
      const found = await findVersion(id, vid, root);
      expect(found).not.toBeNull();
      const compiled = await compileVersion(found!.entry, found!.version);
      expect(compiled.ok).toBe(true);
    }
    const found = await findVersion('GAL-TST-02', 'a', root);
    const fixture = await compileVersion(found!.entry, { id: 'f', label: 'F', style: 'calm', fixture: 'gold-warehouse' });
    expect(fixture.ok).toBe(true);
    const unknown = await compileVersion(found!.entry, { id: 'f', label: 'F', style: 'calm', fixture: 'nope' });
    expect(unknown.ok).toBe(false);
    const sneaky = await compileVersion(found!.entry, { id: 's', label: 'S', style: 'calm', file: '../a.spec.md' });
    expect(sneaky).toEqual({ ok: false, issues: ['The file name must not have a path'] });
    expect(await findVersion('GAL-TST-02', 'zzz', root)).toBeNull();
  });

  it('counts, and tells whether the words are those of the pattern', async () => {
    const found = await findVersion('GAL-TST-02', 'a', root);
    const compiled = await compileVersion(found!.entry, found!.version);
    if (!compiled.ok) throw new Error('does not compile');
    const counts = versionCounts(compiled.project, SPEC_WORDS);
    expect(counts.keyStills).toBe(2);
    expect(counts.wordsMatch).toBe(true);
    expect(counts.seconds).toBeGreaterThan(0);
    expect(versionCounts(compiled.project, `${SPEC_WORDS}And one more line.`).wordsMatch).toBe(false);
  });

  it('counts the faults of a picture in its own viewport, and none where the speaker covers it', async () => {
    const found = await findVersion('GAL-TST-02', 'a', root);
    const compiled = await compileVersion(found!.entry, found!.version);
    if (!compiled.ok) throw new Error('does not compile');
    const { project } = compiled;
    const last = project.story.snapshots.at(-1)?.id;
    const faultsWith = (staging: Staging) => {
      const snapshots = project.story.snapshots.map((one) => (one.id === last ? { ...one, camera: undefined, staging } : one));
      return versionCounts({ ...project, story: { ...project.story, snapshots } }, SPEC_WORDS).pictureFaults;
    };
    expect(faultsWith({ kind: 'content' })).toBe(0);
    // Laid out for the whole output, it is cut off beside a speaker.
    expect(faultsWith({ kind: 'beside', side: 'left' })).toBeGreaterThan(0);
    expect(faultsWith({ kind: 'speaker' })).toBe(0);
  });
});

describe('marks', () => {
  const base: MarksFile = {
    marks: [
      { patternId: 'GAL-TST-01', versionId: 'a', verdict: 'good', note: 'n', at: '2026-01-01T00:00:00.000Z' },
      { patternId: 'GAL-TST-02', versionId: 'a', verdict: 'bad', note: 'm', at: '2026-01-01T00:00:00.000Z' },
    ],
    best: { 'GAL-TST-01': 'a' },
  };
  const NOW = '2026-02-02T00:00:00.000Z';

  it('sets, replaces and clears one mark and leaves the others', () => {
    const added = applyMarkChange(base, { patternId: 'GAL-TST-02', versionId: 'b', verdict: 'fix', note: 'x' }, NOW);
    expect(added.marks).toHaveLength(3);
    const replaced = applyMarkChange(added, { patternId: 'GAL-TST-02', versionId: 'a', verdict: 'good', note: 'y' }, NOW);
    expect(replaced.marks).toHaveLength(3);
    expect(replaced.marks[1]).toEqual({ patternId: 'GAL-TST-02', versionId: 'a', verdict: 'good', note: 'y', at: NOW });
    expect(replaced.marks[0]).toEqual(base.marks[0]);
    const cleared = applyMarkChange(replaced, { patternId: 'GAL-TST-02', versionId: 'a', verdict: null, note: '' }, NOW);
    expect(cleared.marks.map((m) => `${m.patternId}${m.versionId}`)).toEqual(['GAL-TST-01a', 'GAL-TST-02b']);
    expect(base.marks).toHaveLength(2);
  });

  it('sets and clears the best version of one pattern only', () => {
    const set = applyMarkChange(base, { patternId: 'GAL-TST-02', best: 'a' }, NOW);
    expect(set.best).toEqual({ 'GAL-TST-01': 'a', 'GAL-TST-02': 'a' });
    expect(applyMarkChange(set, { patternId: 'GAL-TST-01', best: null }, NOW).best).toEqual({ 'GAL-TST-02': 'a' });
    expect(set.marks).toBe(base.marks);
  });

  it('reads none as empty, backs up before it writes, and loses no other mark', async () => {
    expect(await readMarks(root)).toEqual({ marks: [], best: {} });
    await writeMarks(base, root, backups);
    expect(await readdir(backups).catch(() => [])).toEqual([]);
    const next = applyMarkChange(await readMarks(root), { patternId: 'GAL-TST-01', versionId: 'a', verdict: 'fix', note: 'z' }, NOW);
    await writeMarks(next, root, backups);
    const saved = await readFile(path.join(root, 'marks.json'), 'utf8');
    expect(saved.endsWith('}\n')).toBe(true);
    expect(JSON.parse(saved)).toEqual(next);
    expect(next.marks[1]).toEqual(base.marks[1]);
    const files = await readdir(backups);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^marks-.*\.json$/);
    expect(files[0]).not.toContain(':');
    expect(JSON.parse(await readFile(path.join(backups, files[0] as string), 'utf8'))).toEqual(base);
  });

  it('refuses to write a file that is not valid', async () => {
    await expect(writeMarks({ marks: [{ patternId: 'bad' }] } as unknown as MarksFile, root, backups)).rejects.toThrow();
  });
});

describe('a gallery version', () => {
  const version = { id: 'v3-sol', label: 'v3, GPT-6.2 Sol', style: 'guided', file: 'v3-sol-gpt-6.2-sol.project.json' };

  it('may say how many faults a kept model draft has', () => {
    expect(galleryVersionSchema.safeParse({ ...version, faults: 2 }).success).toBe(true);
    expect(galleryVersionSchema.safeParse({ ...version, faults: 0 }).success).toBe(false);
    expect(galleryVersionSchema.safeParse({ ...version, faults: 1.5 }).success).toBe(false);
  });
});

describe('v3AnswerPath', () => {
  const root = path.join('story');
  it('reads a hand-written answer from its fixture and a draft from its run', () => {
    expect(v3AnswerPath({ id: 'v3-hand', label: 'x', style: 'cinematic', fixture: 'fa-place-route' }, root)).toBe(path.join(root, 'frame-areas', 'fa-place-route.answer.json'));
    const source = 'claude-opus-5-5 (agent), /api/v3-agent, test-runs/v3/fa-food-bank-history-by-content-claude-opus-5-5-agent-2026-12-17T17-37-36.598Z.json';
    expect(v3AnswerPath({ id: 'v3-opus', label: 'x', style: 'guided', file: 'a.project.json', source }, root)).toBe(path.join(root, 'frame-areas', 'drafts', 'fa-food-bank-history.opus.answer.json'));
  });

  it('is null for other versions', () => {
    expect(v3AnswerPath({ id: 'free-first', label: 'x', style: 'guided', file: 'a.project.json', source: 'test-runs/mixed/a.json' }, root)).toBeNull();
  });
});
