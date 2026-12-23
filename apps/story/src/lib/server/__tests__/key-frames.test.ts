import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCaseStory } from '@visual-flow/story-core';
import { applyFrameMarkChange, readFrameMarks, writeFrameMarks } from '../frame-marks';
import { bestSourceKeys } from '../best-versions';
import { galleryRoot } from '../gallery-marks';
import { DEMO_STORIES, type FixtureId } from '@/components/demo-stories';
import { placeOf } from '@/components/story-sections';
import { isPresetVersion, patternSection } from '@/lib/gallery-sections';
import { SECTION_IDS } from '@/lib/sections';
import { framesOf, frameSources, listKeyFrames, NOT_IN_PLAYER, pictureHash, v2Place, versionOrigin } from '../key-frames';
import { findPatterns } from '../gallery';
import { v2Ids } from '../use-cases-v2';

/** These tests read the real gallery file by file and build every story: quick alone, slow when `pnpm check` runs everything at once on Windows. */
vi.setConfig({ testTimeout: 30_000 });

describe('framesOf', () => {
  it('gives each key snapshot once, with labels, a stop time and a hash that follows the picture', () => {
    const project = useCaseStory('kl5-02-timeline-history');
    const frames = framesOf('demo:kl5-02-timeline-history', project);
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.snapshotId)).size).toBe(frames.length);
    const first = frames[0];
    if (!first) throw new Error('no frame');
    expect(first.id).toBe(`demo:kl5-02-timeline-history#${first.snapshotId}#${first.hash}`);
    expect(first.role).toBe('opening');
    const times = frames.map((frame) => frame.timeSeconds);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    const moved = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((snapshot) => (snapshot.id === first.snapshotId ? { ...snapshot, camera: { x: 1, y: 0, width: 1920, height: 1080 } } : snapshot)) } };
    expect(framesOf('x', moved)[0]?.hash).not.toBe(first.hash);
  });
});

describe('pictureHash', () => {
  const still = { id: 'p1', title: 'One', states: { a: { x: 0, y: 0, width: 100, height: 100, opacity: 1 } } };

  it('is what it was for a picture without a layout, so its marks stay', () => {
    expect(pictureHash(still)).toBe('a023bde4f3');
  });

  it('follows the layout of a picture that has one', () => {
    const beside = pictureHash({ ...still, staging: { kind: 'beside', side: 'left' } });
    expect(beside).not.toBe(pictureHash(still));
    expect(beside).not.toBe(pictureHash({ ...still, staging: { kind: 'beside', side: 'right' } }));
  });
});

const made: string[] = [];
const tempRoot = async (): Promise<string> => {
  const dir = await mkdtemp(path.join(tmpdir(), 'kf-'));
  made.push(dir);
  return dir;
};
afterEach(async () => {
  await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('frameSources', () => {
  it('leaves out the v1 of a rebuilt use case and keeps the v1 of a kept one', async () => {
    const keys = (await frameSources(await tempRoot())).map(({ source }) => source.key);
    expect(keys).toContain('demo:kl5-02-timeline-history');
    expect(keys).toContain('demo:beyond-slides');
    expect(keys).not.toContain('demo:kl3-06-move-on-keep-goal');
    expect(keys).toContain('demo:c01-media-library');
    expect(keys).toContain('demo:c02-departments-org');
  });

  it('lists every player story once: every demo but the v1 of the six rebuilt use cases', async () => {
    const keys = (await frameSources(await tempRoot())).map(({ source }) => source.key);
    expect(new Set(keys).size).toBe(keys.length);
    const rebuilt = new Set(['kl2-06-columns-now-next-later', 'kl2-17-leftovers-logo-corner', 'kl3-06-move-on-keep-goal', 'kl3-10-back-saas-whole', 'kl4-11-keep-pro-bright', 'kl5-16-cycle-feedback']);
    const demos = Object.keys(DEMO_STORIES).filter((id) => !rebuilt.has(id)).map((id) => `demo:${id}`).sort();
    expect(keys.filter((key) => key.startsWith('demo:')).sort()).toEqual(demos);
    expect(keys.filter((key) => key.startsWith('v2:'))).toEqual((await v2Ids()).map((id) => `v2:${id}`));
  });

  it('gives each source the section and group of its row', async () => {
    const sources = new Map((await frameSources(await tempRoot())).map(({ source }) => [source.key, source]));
    const groupOf = (key: string): string | undefined => sources.get(key)?.group;
    expect(groupOf('demo:verb-grow')).toBe('Patterns / Build up');
    expect(groupOf('demo:beyond-slides')).toBe('Combined patterns');
    expect(groupOf('demo:verb-highlight')).toBe('Maps / Highlight and colour');
    expect(groupOf('demo:uc-voice-005')).toBe('Storyboards from speech / Recorded voice');
    expect(groupOf('v2:uc-voice-005')).toBe('Storyboards from speech / Recorded voice');
    expect(groupOf('v2:kl2-06-columns-now-next-later')).toBe('Storyboards from speech / Arrange');
    expect(groupOf('demo:c01-media-library')).toBe('Storyboards from scene descriptions');
    expect(sources.get('demo:c01-media-library')?.label).toBe('AI Media Library v1');
    expect(groupOf('demo:fa-agenda')).toBe('Static-slide presets / Agenda');
    expect(groupOf('demo:kl5-14-bullets-agenda')).toBe('Static-slide presets / Agenda');
    expect(groupOf('demo:c03-onboarding-steps')).toBe('Static-slide presets / Other layout stories');
    expect(groupOf('demo:uc-map-008')).toBe('Maps / Photos');
    expect(groupOf('demo:uc-map-011')).toBe('Maps / Highlight and colour');
    const sectionOf = (key: string): string | undefined => sources.get(key)?.section;
    expect(sectionOf('demo:verb-grow')).toBe('patterns');
    expect(sectionOf('demo:beyond-slides')).toBe('combined');
    expect(sectionOf('demo:verb-highlight')).toBe('maps');
    expect(sectionOf('v2:uc-voice-005')).toBe('from-speech');
    expect(sectionOf('demo:c01-media-library')).toBe('from-scenes');
    expect(sectionOf('demo:fa-agenda')).toBe('static-presets');
  });

  it('gives every source of the real gallery one of the six sections, a gallery file the section of its version', async () => {
    const sources = new Map((await frameSources(galleryRoot())).map(({ source }) => [source.key, source]));
    for (const source of sources.values()) expect(SECTION_IDS, source.key).toContain(source.section);
    const pairs: [string, string, string | undefined][] = [
      ['gallery:GAL-UC-22/free-first', 'from-speech', 'Storyboards from speech / Use cases (mixed mode) (gallery)'],
      ['gallery:GAL-DATA-02/c', 'patterns', 'Patterns / Numbers and data (gallery)'],
      ['gallery:GAL-BIZ-16/l0-by-content-scenes', 'from-scenes', 'Storyboards from scene descriptions / Business (gallery)'],
      ['gallery:GAL-BIZ-16/v3-sol', 'static-presets', undefined],
      ['gallery:GAL-CIN-01/v3-opus', 'static-presets', 'Static-slide presets / Cinematic (gallery)'],
      ['gallery:GAL-FLOW-01/a', 'static-presets', undefined],
      ['demo:gold-warehouse', 'combined', undefined],
      ['demo:fa-place-route', 'static-presets', undefined],
    ];
    for (const [key, section, group] of pairs) {
      expect(sources.get(key)?.section, key).toBe(section);
      if (group !== undefined) expect(sources.get(key)?.group, key).toBe(group);
    }
  });

  it('puts the best stories of the real gallery in their sections, whatever the marks', async () => {
    const root = galleryRoot();
    const best = (await frameSources(root, await bestSourceKeys(root))).map(({ source }) => source).filter((source) => source.best);
    expect(best.length).toBeGreaterThan(0);
    const patterns = new Map((await findPatterns(root)).entries.map((entry) => [entry.pattern.id, entry]));
    const expectedSection = (key: string): string | undefined => {
      if (key.startsWith('demo:')) {
        const id = key.slice('demo:'.length) as FixtureId;
        return placeOf(id, 'v1')?.section.id;
      }
      const [patternId, versionId] = key.slice('gallery:'.length).split('/');
      const entry = patterns.get(patternId ?? '');
      const version = entry?.pattern.versions.find((candidate) => candidate.id === versionId);
      if (!entry || !version) return undefined;
      return isPresetVersion(version) ? 'static-presets' : patternSection(entry.pattern).section;
    };
    for (const source of best) {
      if (source.kind === 'v2') continue;
      expect(expectedSection(source.key), source.key).toBeDefined();
      expect(source.section, source.key).toBe(expectedSection(source.key));
    }
    // The named stories, where they are best today.
    const named: Record<string, string> = { 'demo:gold-warehouse': 'combined', 'demo:kl5-02-timeline-history': 'static-presets', 'gallery:GAL-UC-22/free-first': 'from-speech' };
    for (const source of best) {
      const section = named[source.key];
      if (section !== undefined) expect(source.section, source.key).toBe(section);
    }
  });

  it('puts every v2 on disk in the player', async () => {
    const sources = (await frameSources(await tempRoot())).map(({ source }) => source);
    expect(sources.filter((source) => source.kind === 'v2' && source.group.endsWith(NOT_IN_PLAYER)).map((source) => source.key)).toEqual([]);
  });

  it('places a v2 no row lists under Storyboards from speech', () => {
    const lost = { section: 'from-speech', group: 'Storyboards from speech / Not in the player' };
    expect(v2Place('no-such-story')).toEqual(lost);
    expect(v2Place('beyond-slides')).toEqual(lost);
    expect(v2Place('kl2-06-columns-now-next-later')).toEqual({ section: 'from-speech', group: 'Storyboards from speech / Arrange' });
  });

  it('marks the best stories from the real gallery and never a v2', async () => {
    const sources = (await frameSources(galleryRoot(), await bestSourceKeys(galleryRoot()))).map(({ source }) => source);
    const best = new Map(sources.map((source) => [source.key, source.best]));
    expect(best.get('demo:kl5-02-timeline-history')).toBe(true);
    expect(best.get('v2:uc-voice-005')).toBe(false);
    expect(best.get('gallery:GAL-UC-22/free-first')).toBe(true);
  });

  it('has a source for every best key of the real gallery', async () => {
    const keys = new Set((await frameSources(galleryRoot())).map(({ source }) => source.key));
    for (const key of await bestSourceKeys(galleryRoot())) expect(keys.has(key), key).toBe(true);
  });

  it('tells how a gallery version was made', () => {
    expect(versionOrigin('b.spec.md', 'Claude Code, G1')).toBe('by-hand');
    expect(versionOrigin('a.spec.md', 'gpt-6.2-sol, run …')).toBe('spec-by-model');
    expect(versionOrigin('d-x.project.json', 'gpt-6.2-sol, free-run')).toBe('free-by-model');
    expect(versionOrigin('open-x.project.json', 'gpt-6.2-sol, mixed-run open')).toBe('mixed-by-model');
  });
});

describe('listKeyFrames', () => {
  it('lists the frames with no best story and a problem when marks.json is broken', async () => {
    const root = await tempRoot();
    await writeFile(path.join(root, 'marks.json'), '{', 'utf8');
    const list = await listKeyFrames(root);
    expect(list.frames.length).toBeGreaterThan(0);
    expect(list.sources.every((source) => !source.best)).toBe(true);
    expect(list.problems[0]).toMatch(/^marks\.json:/);
    expect(list.bestProblem).toBe(true);
  });

  it('reports a best key that is the key of no source', async () => {
    const root = await tempRoot();
    await mkdir(path.join(root, 'g', 'one'), { recursive: true });
    const pattern = { id: 'GAL-TST-01', title: 't', group: 'Test', phase: 'MX', useCase: null, words: 'w.narration.md', versions: [{ id: 'v1', label: 'v1', style: 'calm', fixture: 'no-such-demo' }] };
    await writeFile(path.join(root, 'g', 'one', 'pattern.json'), JSON.stringify(pattern), 'utf8');
    await writeFile(path.join(root, 'marks.json'), JSON.stringify({ marks: [], best: { 'GAL-TST-01': 'v1' } }), 'utf8');
    const list = await listKeyFrames(root);
    expect(list.problems).toContain('best demo:no-such-demo: no such source');
    expect(list.bestProblem).toBe(true);
  });
});

describe('frame marks', () => {
  const change = { sourceKey: 'demo:a', snapshotId: 'p1', hash: 'h1', verdict: 'good' as const, note: '' };

  it('sets, replaces and takes away one mark without touching others', () => {
    const one = applyFrameMarkChange({ marks: [] }, change, 't1');
    const two = applyFrameMarkChange(one, { ...change, snapshotId: 'p2', verdict: 'bad' }, 't2');
    const replaced = applyFrameMarkChange(two, { ...change, verdict: 'best', note: 'Lovely' }, 't3');
    expect(replaced.marks).toEqual([
      { ...change, verdict: 'best', note: 'Lovely', at: 't3' },
      { ...change, snapshotId: 'p2', verdict: 'bad', at: 't2' },
    ]);
    expect(applyFrameMarkChange(replaced, { ...change, verdict: null }, 't4').marks.map((mark) => mark.snapshotId)).toEqual(['p2']);
  });

  it('writes the file and backs up the one before', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'fm-'));
    const backups = path.join(root, 'backups');
    expect(await readFrameMarks(root)).toEqual({ marks: [] });
    await writeFrameMarks(applyFrameMarkChange({ marks: [] }, change, 't1'), root, backups);
    await writeFrameMarks(applyFrameMarkChange({ marks: [] }, { ...change, verdict: 'fix' }, 't2'), root, backups);
    expect((await readFrameMarks(root)).marks[0]?.verdict).toBe('fix');
    expect((await readdir(backups)).length).toBe(1);
    expect(JSON.parse(await readFile(path.join(root, 'frame-marks.json'), 'utf8')).marks).toHaveLength(1);
  });
});
