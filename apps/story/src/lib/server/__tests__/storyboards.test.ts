import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beyondSlidesStory, validateProject } from '@visual-flow/story-core';
import { MAX_APPROVALS, MAX_NOTES, type NewVersion, type StoryboardEdit, type StoryboardNote } from '@/lib/storyboard-doc';

type Store = typeof import('../storyboards');

const NOW = new Date('2026-12-19T10:00:00.000Z');
const LATER = new Date('2026-12-19T11:00:00.000Z');
const input = { schema: 1 as const, made: 'model' as const, format: 'v3' as const, script: { segments: ['One.'] } };
const project = beyondSlidesStory();
const prompt = { guideVersion: 'abc', system: 'S', user: 'U' };

const newVersion = (patch: Partial<NewVersion> = {}): NewVersion => ({ mode: 'storyboard', input, answer: '{"scenes":[]}', project, costUsd: 0.5, seconds: 4, ...patch });
const randoms = (...values: string[]) => {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)] ?? 'aaaaaa';
};

let tmp = '';
let store: Store;
const root = () => path.join(tmp, 'storyboards');

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'storyboards-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../storyboards');
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

describe('createStoryboard and readStoryboard', () => {
  it('writes storyboard.json, which reads back equal', async () => {
    const doc = await store.createStoryboard('Q3 review!', NOW, randoms('1a2b3c4d'));
    expect(doc.id).toBe('q3-review-1a2b3c');
    expect(existsSync(path.join(root(), doc.id, 'storyboard.json'))).toBe(true);
    expect(await store.readStoryboard(doc.id)).toEqual(doc);
  });

  it('makes a slug of letters only, or `storyboard` when there are none', async () => {
    expect((await store.createStoryboard('Квартал', NOW, randoms('abcdef12'))).id).toBe('storyboard-abcdef');
  });

  it('tries a new suffix when the folder exists', async () => {
    const first = await store.createStoryboard('Same', NOW, randoms('111111'));
    const second = await store.createStoryboard('Same', NOW, randoms('111111', '222222'));
    expect(first.id).toBe('same-111111');
    expect(second.id).toBe('same-222222');
  });

  it('gives up after three tries', async () => {
    await store.createStoryboard('Same', NOW, randoms('111111'));
    await expect(store.createStoryboard('Same', NOW, randoms('111111'))).rejects.toThrow();
  });

  it.each(['../x', 'a/b', 'A', '', 'nul', 'presets'])('reads %j as none', async (id) => {
    expect(await store.readStoryboard(id)).toBeNull();
  });

  it('gives null for an id nobody made', async () => {
    expect(await store.readStoryboard('nobody-123abc')).toBeNull();
  });

  it('throws for a damaged document', async () => {
    const doc = await store.createStoryboard('Broken', NOW, randoms('abcabc'));
    writeFileSync(path.join(root(), doc.id, 'storyboard.json'), '{ not json', 'utf8');
    await expect(store.readStoryboard(doc.id)).rejects.toThrow();
  });
});

describe('storyboardTime', () => {
  it('gives the time of a stored storyboard, from the file store too', async () => {
    const doc = await store.createStoryboard('Timed', NOW, randoms('abcabc'));
    expect(await store.storyboardTime(doc.id)).toBe(NOW.toISOString());
    const { fileStore } = await import('../story-store/file-store');
    expect(await fileStore.readTime(doc.id)).toBe(NOW.toISOString());
  });

  it.each(['nobody-123abc', '../x'])('gives none for %j', async (id) => {
    expect(await store.storyboardTime(id)).toBeNull();
  });

  it('the file store gives none for a storyboard nobody made', async () => {
    const { fileStore } = await import('../story-store/file-store');
    expect(await fileStore.readTime('nobody-123abc')).toBeNull();
  });
});

describe('a folder that holds another storyboard', () => {
  it('is damaged: nothing reads or writes through it, the original stays, the list shows it once', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const copy = 'plain-bbbbbb';
    cpSync(path.join(root(), doc.id), path.join(root(), copy), { recursive: true });
    const before = readFileSync(path.join(root(), doc.id, 'storyboard.json'), 'utf8');
    await expect(store.readStoryboard(copy)).rejects.toThrow();
    const edit: StoryboardEdit = { name: 'X', settings: doc.settings, scenes: [], notes: [], approvals: [] };
    await expect(store.updateStoryboard(copy, edit, LATER)).rejects.toThrow();
    await expect(store.addVersion(copy, newVersion(), LATER)).rejects.toThrow();
    expect(readFileSync(path.join(root(), doc.id, 'storyboard.json'), 'utf8')).toBe(before);
    expect((await store.listStoryboards()).map((entry) => entry.id)).toEqual([doc.id]);
  });
});

describe('listStoryboards', () => {
  it('has none without a folder', async () => {
    expect(await store.listStoryboards()).toEqual([]);
  });

  it('lists newest first and skips a broken or oddly named folder', async () => {
    const older = await store.createStoryboard('Older', NOW, randoms('aaaaaa'));
    const newer = await store.createStoryboard('Newer', LATER, randoms('bbbbbb'));
    mkdirSync(path.join(root(), 'broken-cccccc'));
    writeFileSync(path.join(root(), 'broken-cccccc', 'storyboard.json'), '{ nope', 'utf8');
    mkdirSync(path.join(root(), 'Not A Name'));
    const list = await store.listStoryboards();
    expect(list.map((entry) => entry.id)).toEqual([newer.id, older.id]);
    expect(list[0]).toEqual({ id: newer.id, name: 'Newer', updatedAt: LATER.toISOString(), scenes: 0, versions: 0, editions: ['Original'] });
  });
});

describe('updateStoryboard', () => {
  const edit = (doc: { name: string; settings: StoryboardEdit['settings'] }, patch: Partial<StoryboardEdit> = {}): StoryboardEdit => ({
    name: 'Renamed',
    settings: doc.settings,
    scenes: [{ id: 'scene-aaaa1111', title: 'One', shows: '', speech: 'Words.' }],
    notes: [],
    approvals: [],
    ...patch,
  });

  it('changes the edited fields and updatedAt, and keeps id, createdAt and versions', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const added = await store.addVersion(doc.id, newVersion(), NOW);
    expect(added.kind).toBe('ok');
    const result = await store.updateStoryboard(doc.id, edit(doc), LATER);
    if (result.kind !== 'ok') throw new Error('not ok');
    expect(result.value.name).toBe('Renamed');
    expect(result.value.scenes).toHaveLength(1);
    expect(result.value.id).toBe(doc.id);
    expect(result.value.createdAt).toBe(doc.createdAt);
    expect(result.value.versions).toHaveLength(1);
    expect(result.value.updatedAt).toBe(LATER.toISOString());
    expect(await store.readStoryboard(doc.id)).toEqual(result.value);
  });

  it('says missing for an unknown id', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    expect(await store.updateStoryboard('nobody-123abc', edit(doc))).toEqual({ kind: 'missing' });
  });

  it('takes only the five fields of the edit, even when a caller passes more', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion(), NOW);
    const approvals = [{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }];
    const more = { ...edit(doc, { approvals }), versions: [], id: 'other-bbbbbb', createdAt: LATER.toISOString(), currentVersionId: null } as unknown as StoryboardEdit;
    const result = await store.updateStoryboard(doc.id, more, LATER);
    if (result.kind !== 'ok') throw new Error('not ok');
    expect(result.value.approvals).toEqual(approvals);
    expect((await store.readStoryboard(doc.id))?.approvals).toEqual(approvals);
    expect(result.value.id).toBe(doc.id);
    expect(result.value.createdAt).toBe(doc.createdAt);
    expect(result.value.versions.map((version) => version.id)).toEqual(['v1']);
    expect(result.value.currentVersionId).toBe('v1');
    expect(result.value.name).toBe('Renamed');
  });

  it('built from a stale copy after addVersion, leaves the new version current', async () => {
    const stale = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(stale.id, newVersion(), NOW);
    await store.addVersion(stale.id, newVersion({ mode: 'update', basedOn: 'v1' }), NOW);
    const result = await store.updateStoryboard(stale.id, edit(stale), LATER);
    if (result.kind !== 'ok') throw new Error('not ok');
    expect(result.value.currentVersionId).toBe('v2');
    expect(result.value.versions).toHaveLength(2);
  });

  describe('from a page that did not see the newest version', () => {
    const note = (id: string, versionId: string): StoryboardNote => ({ id, scope: 'story', versionId, text: 'Calmer', at: NOW.toISOString() });
    const approval = (versionId: string, frameId = 'p1') => ({ versionId, frameId, at: NOW.toISOString() });
    const copies = { notes: [note('n-copy', 'v2')], approvals: [approval('v2')] };

    /** v1 with marks, and v2, which a run made with copies of them; the document as the page has it, from before v2. */
    async function ran() {
      const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
      await store.addVersion(doc.id, newVersion(), NOW);
      const page = edit(doc, { notes: [note('n-1', 'v1')], approvals: [approval('v1')] });
      await store.updateStoryboard(doc.id, page, NOW);
      await store.addVersion(doc.id, newVersion({ mode: 'look', basedOn: 'v1' }), NOW, () => copies);
      return { id: doc.id, page };
    }
    const saved = async (id: string, save: Parameters<typeof store.updateStoryboard>[1]) => {
      const result = await store.updateStoryboard(id, save, LATER);
      if (result.kind !== 'ok') throw new Error('not ok');
      expect(await store.readStoryboard(id)).toEqual(result.value);
      return { notes: result.value.notes.map((one) => one.id), approvals: result.value.approvals.map((one) => `${one.versionId} ${one.frameId}`) };
    };

    it('keeps the copied notes and approvals of the later version, and what the page changed on the known one', async () => {
      const { id, page } = await ran();
      expect(await saved(id, { ...page, approvals: [approval('v1', 'p2')], knownVersionId: 'v1' })).toEqual({ notes: ['n-1', 'n-copy'], approvals: ['v1 p2', 'v2 p1'] });
    });

    it('keeps those of all versions for a page that knew none', async () => {
      const { id, page } = await ran();
      expect(await saved(id, { ...page, notes: [], approvals: [], knownVersionId: null })).toEqual({ notes: ['n-1', 'n-copy'], approvals: ['v1 p1', 'v2 p1'] });
    });

    it('takes away what the page deleted on a version it knows', async () => {
      const { id, page } = await ran();
      expect(await saved(id, { ...page, knownVersionId: 'v2' })).toEqual({ notes: ['n-1'], approvals: ['v1 p1'] });
    });

    it('has no mark twice when the page sends it too', async () => {
      const { id, page } = await ran();
      const both = { notes: [...page.notes, ...copies.notes], approvals: [...page.approvals, ...copies.approvals] };
      expect(await saved(id, { ...page, ...both, knownVersionId: 'v1' })).toEqual({ notes: ['n-1', 'n-copy'], approvals: ['v1 p1', 'v2 p1'] });
    });

    it('replaces both lists as they are without the field', async () => {
      const { id, page } = await ran();
      expect(await saved(id, page)).toEqual({ notes: ['n-1'], approvals: ['v1 p1'] });
    });
  });
});

describe('restoreVersion', () => {
  it('makes an earlier version current and keeps the rest', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion(), NOW);
    await store.addVersion(doc.id, newVersion({ mode: 'update', basedOn: 'v1' }), NOW);
    const result = await store.restoreVersion(doc.id, 'v1', LATER);
    if (result.kind !== 'ok') throw new Error('not ok');
    expect(result.value.currentVersionId).toBe('v1');
    expect(result.value.updatedAt).toBe(LATER.toISOString());
    expect(result.value.versions).toHaveLength(2);
    expect((await store.readStoryboard(doc.id))?.currentVersionId).toBe('v1');
  });

  it('says unknown-version for a version it does not hold and missing for no storyboard', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    expect(await store.restoreVersion(doc.id, 'v9')).toEqual({ kind: 'unknown-version' });
    expect(await store.restoreVersion('nobody-123abc', 'v1')).toEqual({ kind: 'missing' });
    expect(await store.restoreVersion('../x', 'v1')).toEqual({ kind: 'missing' });
  });

  it('throws for a damaged document and writes nothing', async () => {
    const doc = await store.createStoryboard('Broken', NOW, randoms('abcabc'));
    const file = path.join(root(), doc.id, 'storyboard.json');
    writeFileSync(file, '{ not json', 'utf8');
    await expect(store.restoreVersion(doc.id, 'v1')).rejects.toThrow();
    expect(readFileSync(file, 'utf8')).toBe('{ not json');
  });

  it('runs after an addVersion that started first: the restore wins, the new version stays', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion(), NOW);
    const [added, restored] = await Promise.all([store.addVersion(doc.id, newVersion({ mode: 'update', basedOn: 'v1' }), NOW), store.restoreVersion(doc.id, 'v1', LATER)]);
    expect(added.kind).toBe('ok');
    expect(restored.kind).toBe('ok');
    const after = await store.readStoryboard(doc.id);
    expect(after?.versions.map((version) => version.id)).toEqual(['v1', 'v2']);
    expect(after?.currentVersionId).toBe('v1');
  });
});

describe('addVersion and readVersion', () => {
  it('refuses the 201st version and leaves a readable document', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const first = await store.addVersion(doc.id, newVersion({ project: null }), NOW);
    if (first.kind !== 'ok') throw new Error('not ok');
    const file = path.join(root(), doc.id, 'storyboard.json');
    const full = { ...first.value.doc, versions: Array.from({ length: 200 }, (_, index) => ({ ...first.value.version, id: `v${index + 1}`, answerFile: `v${index + 1}.answer.json` })), currentVersionId: 'v200' };
    writeFileSync(file, JSON.stringify(full), 'utf8');
    expect(await store.addVersion(doc.id, newVersion(), LATER)).toEqual({ kind: 'full' });
    expect(existsSync(path.join(root(), doc.id, 'v201.answer.json'))).toBe(false);
    expect((await store.readStoryboard(doc.id))?.versions).toHaveLength(200);
  });

  it('refuses a project that is not a story before writing anything', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const before = await store.readStoryboard(doc.id);
    const result = await store.addVersion(doc.id, newVersion({ project: { nope: true } }), LATER);
    expect(result.kind).toBe('invalid-project');
    if (result.kind !== 'invalid-project') throw new Error('not refused');
    expect(result.issue).not.toBe('');
    expect(readdirSync(path.join(root(), doc.id)).filter((file) => file.startsWith('v1.'))).toEqual([]);
    expect(await store.readStoryboard(doc.id)).toEqual(before);
  });

  it('stores the project as validateProject returns it', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const checked = validateProject(project);
    if (!checked.ok) throw new Error('the test project is no story');
    await store.addVersion(doc.id, newVersion({ project: { ...project, extra: 'dropped' } }), NOW);
    expect(JSON.parse(readFileSync(path.join(root(), doc.id, 'v1.project.json'), 'utf8'))).toEqual(JSON.parse(JSON.stringify(checked.project)));
  });

  it('treats a stored project that is not a story as damaged', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion(), NOW);
    writeFileSync(path.join(root(), doc.id, 'v1.project.json'), '{"nope":true}', 'utf8');
    await expect(store.readVersion(doc.id, 'v1')).rejects.toThrow();
  });

  it('writes v1 then v2 with their files, the answer verbatim', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const first = await store.addVersion(doc.id, newVersion({ answer: 'not json at all', prompt }), NOW);
    if (first.kind !== 'ok') throw new Error('not ok');
    expect(first.value.version.id).toBe('v1');
    expect(first.value.doc.currentVersionId).toBe('v1');
    const folder = path.join(root(), doc.id);
    expect(readFileSync(path.join(folder, 'v1.answer.json'), 'utf8')).toBe('not json at all');
    expect(JSON.parse(readFileSync(path.join(folder, 'v1.project.json'), 'utf8'))).toEqual(JSON.parse(JSON.stringify(project)));
    expect(JSON.parse(readFileSync(path.join(folder, 'v1.prompt.json'), 'utf8'))).toEqual(prompt);
    const second = await store.addVersion(doc.id, newVersion({ mode: 'update', basedOn: 'v1', project: null }), LATER);
    if (second.kind !== 'ok') throw new Error('not ok');
    expect(second.value.version.id).toBe('v2');
    expect(second.value.version.projectFile).toBeNull();
    expect(second.value.version.promptFile).toBeNull();
    expect(existsSync(path.join(folder, 'v2.project.json'))).toBe(false);
    expect(second.value.doc.currentVersionId).toBe('v2');
    expect(second.value.doc.versions.map((version) => version.id)).toEqual(['v1', 'v2']);
  });

  it('says unknown-version for a wrong basedOn and missing for no storyboard', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    expect(await store.addVersion(doc.id, newVersion({ mode: 'update', basedOn: 'v3' }))).toEqual({ kind: 'unknown-version' });
    expect(await store.addVersion('nobody-123abc', newVersion())).toEqual({ kind: 'missing' });
  });

  it('keeps both changes when an update and a new version start together', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const [updated, added] = await Promise.all([
      store.updateStoryboard(doc.id, { name: 'Together', settings: doc.settings, scenes: [], notes: [], approvals: [] }, LATER),
      store.addVersion(doc.id, newVersion(), NOW),
    ]);
    expect(updated.kind).toBe('ok');
    expect(added.kind).toBe('ok');
    const after = await store.readStoryboard(doc.id);
    expect(after?.name).toBe('Together');
    expect(after?.versions.map((version) => version.id)).toEqual(['v1']);
  });

  it('leaves no temp file in the folder', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion({ prompt }), NOW);
    expect(readdirSync(path.join(root(), doc.id)).filter((file) => file.endsWith('.tmp'))).toEqual([]);
  });

  it('carries the base approvals on fixed frames to an update, keeps the base ones, and reads the update record back', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion(), NOW);
    const approvals = [
      { versionId: 'v1', frameId: 'p1', at: NOW.toISOString() },
      { versionId: 'v1', frameId: 'p3', at: NOW.toISOString() },
    ];
    await store.updateStoryboard(doc.id, { name: 'Plain', settings: doc.settings, scenes: [], notes: [], approvals }, NOW);
    const update = {
      notes: [{ id: 'n-v1-frame-abc', scope: 'frame' as const, target: 'p3', versionId: 'v1', text: 'Truck.', at: NOW.toISOString() }],
      fixed: { frames: ['p1', 'p2'], approved: ['p1'], keyVisuals: ['warehouse'] },
      notApplied: [{ noteId: 'n-v1-frame-abc', partly: true, reason: 'Half of it.' }],
    };
    const added = await store.addVersion(doc.id, newVersion({ mode: 'update', basedOn: 'v1', update }), LATER);
    if (added.kind !== 'ok') throw new Error('not ok');
    expect(added.value.doc.approvals).toEqual([...approvals, { versionId: 'v2', frameId: 'p1', at: LATER.toISOString() }]);
    expect((await store.readStoryboard(doc.id))?.approvals).toEqual(added.value.doc.approvals);
    expect((await store.readVersion(doc.id, 'v2'))?.version.update).toEqual(update);
  });

  it('keeps the scenes of a version and what a run of scenes kept', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    const scenes = [{ sceneId: 'scene-a', title: 'One', shows: '', first: 1, last: 1, answerSceneId: 'one' }];
    const kept = { scenes: ['one'], frames: ['p1'] };
    await store.addVersion(doc.id, newVersion({ scenes }), NOW);
    await store.addVersion(doc.id, newVersion({ mode: 'scenes', basedOn: 'v1', scenes, kept }), LATER);
    expect((await store.readStoryboard(doc.id))?.versions).toMatchObject([{ id: 'v1', scenes }, { id: 'v2', mode: 'scenes', basedOn: 'v1', scenes, kept }]);
    expect('kept' in ((await store.readVersion(doc.id, 'v1'))?.version ?? {})).toBe(false);
  });

  describe('marks a version brings along', () => {
    const note = (id: string, versionId = 'v1') => ({ id, scope: 'story' as const, versionId, text: 'Calmer', at: NOW.toISOString() });
    const approval = (frameId: string, versionId = 'v1') => ({ versionId, frameId, at: NOW.toISOString() });
    const withMarks = async (notes: ReturnType<typeof note>[], approvals: ReturnType<typeof approval>[]) => {
      const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
      await store.addVersion(doc.id, newVersion(), NOW);
      await store.updateStoryboard(doc.id, { name: 'Plain', settings: doc.settings, scenes: [], notes, approvals }, NOW);
      return doc.id;
    };

    it('are made from the document as it is in the queue, with the marks written during the run', async () => {
      const id = await withMarks([], []);
      const doc = await store.readStoryboard(id);
      if (!doc) throw new Error('no document');
      const save = store.updateStoryboard(id, { name: 'Plain', settings: doc.settings, scenes: [], notes: [note('n-late')], approvals: [approval('p1')] }, NOW);
      const added = await store.addVersion(id, newVersion(), LATER, (now, versionId) => ({
        notes: now.notes.map((one) => ({ ...one, id: `${one.id}-copy`, versionId })),
        approvals: now.approvals.map((one) => ({ ...one, versionId })),
      }));
      await save;
      if (added.kind !== 'ok') throw new Error('not ok');
      expect(added.value.doc.notes).toEqual([note('n-late'), note('n-late-copy', 'v2')]);
      expect(added.value.doc.approvals).toEqual([approval('p1'), approval('p1', 'v2')]);
      expect(await store.readStoryboard(id)).toEqual(added.value.doc);
    });

    it('are cut where the document is full: the version is kept all the same', async () => {
      const id = await withMarks(Array.from({ length: MAX_NOTES - 1 }, (_, index) => note(`n-${index}`)), Array.from({ length: MAX_APPROVALS - 2 }, (_, index) => approval(`f${index}`)));
      const added = await store.addVersion(id, newVersion(), LATER, (_doc, versionId) => ({
        notes: [note('n-a', versionId), note('n-b', versionId)],
        approvals: ['a', 'b', 'c'].map((frameId) => approval(frameId, versionId)),
      }));
      if (added.kind !== 'ok') throw new Error('not ok');
      const { notes, approvals } = added.value.doc;
      expect([notes.length, notes.at(-1)?.id]).toEqual([MAX_NOTES, 'n-a']);
      expect([approvals.length, approvals.at(-1)?.frameId]).toEqual([MAX_APPROVALS, 'b']);
    });
  });

  it('carries no approvals to a version that is no update', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion(), NOW);
    const approvals = [{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }];
    await store.updateStoryboard(doc.id, { name: 'Plain', settings: doc.settings, scenes: [], notes: [], approvals }, NOW);
    const added = await store.addVersion(doc.id, newVersion(), LATER);
    if (added.kind !== 'ok') throw new Error('not ok');
    expect(added.value.doc.approvals).toEqual(approvals);
  });

  it('reads a version with its answer, project and prompt, and null for an unknown one', async () => {
    const doc = await store.createStoryboard('Plain', NOW, randoms('aaaaaa'));
    await store.addVersion(doc.id, newVersion({ prompt }), NOW);
    const found = await store.readVersion(doc.id, 'v1');
    expect(found?.answer).toBe('{"scenes":[]}');
    expect(found?.project).toEqual(JSON.parse(JSON.stringify(project)));
    expect(found?.prompt).toEqual(prompt);
    expect(await store.readVersion(doc.id, 'v2')).toBeNull();
    expect(await store.readVersion(doc.id, '../x')).toBeNull();
  });
});
