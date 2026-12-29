import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewVersion, StoryboardDoc, StoryboardEdit, StoryboardNote, StoryboardSave, StoryboardScene } from '@/lib/storyboard-doc';
import { partsOf, saveBase } from '@/lib/storyboard-merge';

/** A page that says what it started from, beside somebody else who writes too (P3.3). */

type Store = typeof import('../storyboards');

const NOW = new Date('2026-12-29T10:00:00.000Z');
const LATER = new Date('2026-12-29T11:00:00.000Z');
const scene = (id: string, speech = id): StoryboardScene => ({ id: `scene-${id}`, title: '', shows: '', speech });
const note = (id: string): StoryboardNote => ({ id, scope: 'story', versionId: 'v1', text: id, at: NOW.toISOString() });
const newVersion: NewVersion = { mode: 'storyboard', input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: ['One.'] } }, answer: '{"scenes":[]}', project: null, costUsd: 0, seconds: 1 };

let tmp = '';
let store: Store;
let id = '';
const file = () => path.join(tmp, 'storyboards', id, 'storyboard.json');
const text = () => readFileSync(file(), 'utf8');

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'merge-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../storyboards');
  id = (await store.createStoryboard('Story', NOW, () => 'aaaaaa', { scenes: [scene('a'), scene('b')] })).id;
  await store.addVersion(id, newVersion, NOW);
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const docOf = async (editionId = 'e1'): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const editOf = ({ name, settings, scenes, notes, approvals }: StoryboardDoc): StoryboardEdit => ({ name, settings, scenes, notes, approvals });
/** A page that loaded `doc` and saves with a change. */
const pageSaves = (doc: StoryboardDoc, change: Partial<StoryboardEdit>, over: Partial<StoryboardSave> = {}, editionId = 'e1') => {
  const edit = { ...editOf(doc), ...change };
  return store.updateStoryboard(id, { ...edit, base: saveBase(partsOf(doc), edit), knownVersionId: doc.versions.at(-1)?.id ?? null, ...over }, LATER, editionId);
};
const harness = (change: (doc: StoryboardDoc) => Partial<StoryboardEdit>, editionId = 'e1') => store.editStoryboard(id, change, NOW, editionId);
const withSpeech = (doc: StoryboardDoc, sceneId: string, speech: string) => ({ scenes: doc.scenes.map((one) => (one.id === sceneId ? { ...one, speech } : one)) });
const speeches = async () => (await docOf()).scenes.map(({ speech }) => speech);
const lora = (doc: StoryboardDoc) => ({ settings: { ...doc.settings, font: 'lora' as const } });

describe('the page and a harness', () => {
  it('page first: different scenes are both there', async () => {
    await pageSaves(await docOf(), withSpeech(await docOf(), 'scene-a', 'Page'));
    await harness((doc) => withSpeech(doc, 'scene-b', 'Harness'));
    expect(await speeches()).toEqual(['Page', 'Harness']);
  });

  it('harness first: different scenes are both there, and the answer has both', async () => {
    const loaded = await docOf();
    await harness((doc) => withSpeech(doc, 'scene-b', 'Harness'));
    const result = await pageSaves(loaded, withSpeech(loaded, 'scene-a', 'Page'));
    expect(result).toMatchObject({ kind: 'ok', value: { updatedAt: LATER.toISOString(), scenes: [{ speech: 'Page' }, { speech: 'Harness' }] } });
    expect(await speeches()).toEqual(['Page', 'Harness']);
  });

  it('harness first, the same scene: refused, and the file stays as it is', async () => {
    const loaded = await docOf();
    await harness((doc) => withSpeech(doc, 'scene-a', 'Harness'));
    const before = text();
    await expect(pageSaves(loaded, { ...withSpeech(loaded, 'scene-a', 'Page'), name: 'New' })).rejects.toMatchObject({ name: 'SaveConflict', parts: ['scene:scene-a'] });
    expect(text()).toBe(before);
  });

  it('page first, the same scene: the harness works on the page’s words, and the next save of the page is refused', async () => {
    const loaded = await docOf();
    await pageSaves(loaded, withSpeech(loaded, 'scene-a', 'Page'));
    const saved = await docOf();
    await harness((doc) => withSpeech(doc, 'scene-a', `${doc.scenes[0]?.speech} and harness`));
    await expect(pageSaves(saved, withSpeech(saved, 'scene-a', 'Page 2'))).rejects.toMatchObject({ parts: ['scene:scene-a'] });
    expect(await speeches()).toEqual(['Page and harness', 'b']);
  });

  it('a scene and the look, and notes of both', async () => {
    const loaded = await docOf();
    await harness((doc) => ({ ...lora(doc), notes: [...doc.notes, note('n-h')] }));
    await pageSaves(loaded, { ...withSpeech(loaded, 'scene-a', 'Page'), notes: [note('n-p')], approvals: [{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }] });
    expect(await docOf()).toMatchObject({ settings: { font: 'lora' }, scenes: [{ speech: 'Page' }, { speech: 'b' }], notes: [{ id: 'n-h' }, { id: 'n-p' }], approvals: [{ frameId: 'p1' }] });
  });

  it('a save without a base writes all, as before', async () => {
    const loaded = await docOf();
    await harness((doc) => withSpeech(doc, 'scene-b', 'Harness'));
    await store.updateStoryboard(id, { ...editOf(loaded), ...withSpeech(loaded, 'scene-a', 'Page') }, LATER, 'e1');
    expect(await speeches()).toEqual(['Page', 'b']);
  });

  it('39 scenes and one more from each side: the scenes are the conflict', async () => {
    await harness(() => ({ scenes: Array.from({ length: 39 }, (_, index) => scene(`x${index}`)) }));
    const loaded = await docOf();
    await harness((doc) => ({ scenes: [...doc.scenes, scene('h')] }));
    await expect(pageSaves(loaded, { scenes: [...loaded.scenes, scene('p')] })).rejects.toMatchObject({ parts: ['scenes'] });
    expect((await docOf()).scenes).toHaveLength(40);
  });

  it('notes and approvals over their limit: those the page added are the conflict', async () => {
    const approvals = (from: string, count: number) => Array.from({ length: count }, (_, index) => ({ versionId: 'v1', frameId: `${from}${index}`, at: NOW.toISOString() }));
    const notes = (from: string, count: number) => Array.from({ length: count }, (_, index) => note(`n-${from}${index}`));
    await harness(() => ({ notes: notes('a', 1999), approvals: approvals('a', 3999) }));
    const loaded = await docOf();
    await harness((doc) => ({ notes: [...doc.notes, note('n-h')], approvals: [...doc.approvals, ...approvals('h', 1)] }));
    await expect(pageSaves(loaded, { notes: [...loaded.notes, note('n-p')], approvals: [...loaded.approvals, ...approvals('p', 1)] })).rejects.toMatchObject({ parts: ['note:n-p', 'approval:v1/p0'] });
  });
});

describe('a save whose answer was lost', () => {
  it('and that was written: the next one says so and is saved; words of somebody else are still a conflict', async () => {
    const loaded = await docOf();
    await pageSaves(loaded, withSpeech(loaded, 'scene-a', 'One'));
    const unsure = { 'scene:scene-a': [scene('a', 'One')] };
    await expect(pageSaves(loaded, withSpeech(loaded, 'scene-a', 'One two'))).rejects.toMatchObject({ parts: ['scene:scene-a'] });
    await pageSaves(loaded, withSpeech(loaded, 'scene-a', 'One two'), { unsure });
    expect(await speeches()).toEqual(['One two', 'b']);
    await harness((doc) => withSpeech(doc, 'scene-a', 'Harness'));
    await expect(pageSaves(loaded, withSpeech(loaded, 'scene-a', 'One two three'), { unsure })).rejects.toMatchObject({ parts: ['scene:scene-a'] });
    expect(await speeches()).toEqual(['Harness', 'b']);
  });
});

describe('what is no reason to refuse a save', () => {
  it('a new version, a restore, a new variant, and an edit in another variant', async () => {
    const loaded = await docOf();
    await store.addVersion(id, { ...newVersion, mode: 'storyboard' }, NOW, () => ({ notes: [{ ...note('n-v2'), versionId: 'v2' }], approvals: [] }), 'e1');
    await store.restoreVersion(id, 'v1', NOW);
    await store.addVersion(id, newVersion, NOW, undefined, 'e1');
    await store.createEdition(id, { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' }, NOW);
    await harness((doc) => withSpeech(doc, 'scene-b', 'Other variant'), 'e2');
    await pageSaves(loaded, withSpeech(loaded, 'scene-a', 'Page'));
    expect(await docOf()).toMatchObject({ currentVersionId: 'v3', versions: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }], notes: [{ id: 'n-v2' }], scenes: [{ speech: 'Page' }, { speech: 'Other variant' }] });
  });

  it('but the same words changed through another variant are', async () => {
    await store.createEdition(id, { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' }, NOW);
    const loaded = await docOf();
    await harness((doc) => withSpeech(doc, 'scene-a', 'Other variant'), 'e2');
    await expect(pageSaves(loaded, withSpeech(loaded, 'scene-a', 'Page'))).rejects.toMatchObject({ parts: ['scene:scene-a'] });
  });

  it('marks on versions that were deleted meanwhile are dropped', async () => {
    const loaded = await docOf();
    await store.deleteVersions(id, 'v1', NOW, 'e1');
    await pageSaves(loaded, { ...withSpeech(loaded, 'scene-a', 'Page'), notes: [note('n-p')] });
    expect(await docOf()).toMatchObject({ notes: [], versions: [], scenes: [{ speech: 'Page' }, { speech: 'b' }] });
  });

  it('a look that the page took for the other kind: it is not written, and the rest is', async () => {
    await store.createEdition(id, { name: 'Own', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' }, NOW);
    const loaded = await docOf('e2');
    await store.changeEdition(id, 'e2', { hasOwnLook: true }, NOW);
    await harness((doc) => ({ settings: { ...doc.settings, font: 'manrope' } }), 'e2');
    await pageSaves(loaded, { ...lora(loaded), ...withSpeech(loaded, 'scene-a', 'Page') }, { hasOwnLook: false }, 'e2');
    expect(await docOf('e2')).toMatchObject({ settings: { font: 'manrope' }, scenes: [{ speech: 'Page' }, { speech: 'b' }] });
    expect((await docOf()).settings.font).toBe(loaded.settings.font);
    await expect(pageSaves(loaded, lora(loaded), { hasOwnLook: true }, 'e2')).rejects.toMatchObject({ parts: ['settings.font'] });
  });
});

describe('another server that is faster', () => {
  /** The first save finds that the document was changed; `before` is that change. */
  async function overtaken(before: (doc: { scenes: StoryboardScene[] }) => void): Promise<void> {
    const { fileStore } = await import('../story-store/file-store');
    const { StaleStoryError } = await import('../story-store/types');
    vi.spyOn(fileStore, 'save').mockImplementationOnce(async () => {
      const stored = JSON.parse(text()) as { scenes: StoryboardScene[] };
      before(stored);
      writeFileSync(file(), JSON.stringify(stored), 'utf8');
      throw new StaleStoryError();
    });
  }

  it('the merge is made on the newer document', async () => {
    const loaded = await docOf();
    await overtaken((stored) => (stored.scenes = [scene('a'), scene('b', 'Faster')]));
    await pageSaves(loaded, withSpeech(loaded, 'scene-a', 'Page'));
    expect(await speeches()).toEqual(['Page', 'Faster']);
  });

  it('and is refused there when it changed the same part', async () => {
    const loaded = await docOf();
    await overtaken((stored) => (stored.scenes = [scene('a', 'Faster'), scene('b')]));
    await expect(pageSaves(loaded, withSpeech(loaded, 'scene-a', 'Page'))).rejects.toMatchObject({ parts: ['scene:scene-a'] });
    expect(await speeches()).toEqual(['Faster', 'b']);
  });
});
