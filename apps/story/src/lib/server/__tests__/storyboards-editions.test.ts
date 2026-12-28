import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beyondSlidesStory } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewVersion, StoryboardDoc } from '@/lib/storyboard-doc';

type Store = typeof import('../storyboards');

const NOW = new Date('2026-12-23T10:00:00.000Z');
const AT = NOW.toISOString();
const input = { schema: 1 as const, made: 'model' as const, format: 'key-frames' as const, script: { segments: ['One.'] } };
const newVersion = (patch: Partial<NewVersion> = {}): NewVersion => ({ mode: 'storyboard', input, answer: '{"scenes":[]}', project: beyondSlidesStory(), costUsd: 0.5, seconds: 4, ...patch });
const prompt = { guideVersion: 'abc', system: 'S', user: 'U' };

let tmp = '';
let store: Store;
let id = '';
const file = (name: string) => path.join(tmp, 'storyboards', id, name);

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'editions-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../storyboards');
  id = (await store.createStoryboard('Plain', NOW, () => 'aaaaaa')).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const add = async (version: NewVersion, editionId?: string) => {
  const result = await store.addVersion(id, version, NOW, undefined, editionId);
  if (result.kind !== 'ok') throw new Error(result.kind);
  return result.value;
};
const variant = async (over: Partial<Parameters<Store['createEdition']>[1]> = {}) => {
  const view = await store.createEdition(id, { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look: 'shared', ...over }, NOW);
  if (view === null) throw new Error('no storyboard');
  return view;
};
const docOf = async (editionId: string): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const edited = ({ name, settings, scenes, notes, approvals }: StoryboardDoc) => ({ name, settings, scenes, notes, approvals });

describe('a file from before variants', () => {
  const old = () => ({ ...edited(JSON.parse(readFileSync(file('storyboard.json'), 'utf8'))), schema: 1 });

  it('is read as it is, and kept beside the new one at the first change only', async () => {
    const doc = await docOf('e1');
    writeFileSync(file('storyboard.json'), JSON.stringify(doc), 'utf8');
    expect(old().schema).toBe(1);
    expect(await store.readStoryboard(id)).toEqual(doc);
    expect(existsSync(file('storyboard.schema1.json'))).toBe(false);

    await store.updateStoryboard(id, { ...edited(doc), name: 'Second' }, NOW);
    await store.updateStoryboard(id, { ...edited(doc), name: 'Third' }, NOW);
    expect(JSON.parse(readFileSync(file('storyboard.schema1.json'), 'utf8'))).toEqual(doc);
    expect(JSON.parse(readFileSync(file('storyboard.json'), 'utf8'))).toMatchObject({ schema: 3, name: 'Third' });
  });
});

describe('createEdition', () => {
  it('starts empty in another shape, with the settings of the first', async () => {
    await add(newVersion());
    const { doc, editionId, editions } = await variant();
    expect(editionId).toBe('e2');
    expect(editions.map(({ name, shape, versions }) => [name, shape, versions])).toEqual([['Original', '16:9', 1], ['Vertical', '9:16', 0]]);
    expect([doc.versions, doc.currentVersionId, doc.settings.format.shape, doc.settings.style]).toEqual([[], null, '9:16', { presetId: 'business' }]);
    expect((await docOf('e1')).settings.format.shape).toBe('16:9');
  });

  it('starts with a copy of the current key frames, their files, notes and approvals', async () => {
    await add(newVersion({ prompt }));
    const note = { id: 'n-1', scope: 'story' as const, versionId: 'v1', text: 'Calmer', at: AT };
    await store.updateStoryboard(id, { ...edited(await docOf('e1')), notes: [note], approvals: [{ versionId: 'v1', frameId: 'p1', at: AT }] }, NOW);

    const { doc, editions } = await variant({ name: 'Bold', shape: '16:9', start: 'copy' });
    expect(doc.versions).toMatchObject([{ id: 'v2', mode: 'copy', copiedFrom: 'v1', costUsd: 0, seconds: 0 }]);
    expect(doc.currentVersionId).toBe('v2');
    expect(doc.notes).toMatchObject([{ versionId: 'v2', text: 'Calmer' }]);
    expect(doc.notes[0]?.id).not.toBe('n-1');
    expect(doc.approvals).toEqual([{ versionId: 'v2', frameId: 'p1', at: AT }]);
    for (const part of ['answer', 'project', 'prompt']) expect(readFileSync(file(`v2.${part}.json`), 'utf8')).toBe(readFileSync(file(`v1.${part}.json`), 'utf8'));
    expect((await store.readVersion(id, 'v2'))?.version).toEqual(doc.versions[0]);
    expect((await docOf('e1')).notes).toEqual([note]);
    expect(editions).toHaveLength(2);
  });

  it('starts with a copy of the current animated draft, which stays a draft', async () => {
    await add(newVersion({ prompt }));
    await add(newVersion({ mode: 'animated', input: { ...input, format: 'v3' } }));
    const { doc, editions } = await variant({ name: 'Bold', shape: '16:9', start: 'copy' });
    expect(doc.versions).toMatchObject([{ id: 'v3', mode: 'copy', copiedFrom: 'v2', input: { format: 'v3' } }]);
    expect(editions.map(({ keyFramesId, keyFramesShape }) => [keyFramesId, keyFramesShape])).toEqual([['v2', '16:9'], ['v3', '16:9']]);
  });

  it('copies an update without its base and its record', async () => {
    await add(newVersion());
    const update = { notes: [], fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [] };
    await add(newVersion({ mode: 'update', basedOn: 'v1', update }));
    const { doc } = await variant({ shape: '16:9', start: 'copy' });
    expect(doc.versions[0]).toMatchObject({ mode: 'copy', copiedFrom: 'v2' });
    expect(doc.versions[0]).not.toHaveProperty('basedOn');
    expect(doc.versions[0]).not.toHaveProperty('update');
    expect(await add(newVersion({ mode: 'update', basedOn: 'v3', update }))).toMatchObject({ version: { id: 'v4', basedOn: 'v3' } });
  });

  it('refuses a copy in another shape or of nothing, and an unknown variant, and writes nothing', async () => {
    const before = readFileSync(file('storyboard.json'), 'utf8');
    await expect(variant({ shape: '16:9', start: 'copy' })).rejects.toMatchObject({ status: 400 });
    await expect(variant({ from: 'e7' })).rejects.toMatchObject({ status: 404 });
    expect(readFileSync(file('storyboard.json'), 'utf8')).toBe(before);
    await add(newVersion());
    await expect(variant({ start: 'copy' })).rejects.toMatchObject({ status: 400 });
    expect(existsSync(file('v2.answer.json'))).toBe(false);
  });

  it('remembers the variant it adapts, without a picture of it, and refuses one without key frames', async () => {
    await expect(variant({ start: 'adapt' })).rejects.toMatchObject({ status: 400 });
    expect((await store.readEdition(id))?.editions).toHaveLength(1);
    await add(newVersion());
    const { doc, editions } = await variant({ start: 'adapt' });
    expect(doc.versions).toEqual([]);
    expect(editions.map(({ adaptedFrom }) => adaptedFrom)).toEqual([undefined, 'e1']);
    // Kept in the file.
    expect((await store.readEdition(id, { editionId: 'e2' }))?.editions[1]).toMatchObject({ adaptedFrom: 'e1', keyFramesId: null });
  });

  it('refuses the 13th variant', async () => {
    for (let count = 2; count <= 12; count += 1) await variant({ name: `Number ${count}` });
    await expect(variant()).rejects.toMatchObject({ status: 409 });
  });

  it('gives null for no storyboard', async () => {
    expect(await store.createEdition('nobody-123abc', { name: 'X', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' })).toBeNull();
    expect(await store.changeEdition('../x', 'e1', { name: 'X' })).toBeNull();
  });
});

describe('with several variants', () => {
  it('asks which one, but finds it from a base version', async () => {
    await add(newVersion());
    await variant();
    await expect(store.readStoryboard(id)).rejects.toMatchObject({ status: 400 });
    await expect(store.updateStoryboard(id, edited(await docOf('e1')))).rejects.toMatchObject({ status: 400 });
    await expect(store.addVersion(id, newVersion())).rejects.toMatchObject({ status: 400 });
    expect((await store.readStoryboard(id, { versionId: 'v1' }))?.currentVersionId).toBe('v1');
    await expect(store.readStoryboard(id, { versionId: 'v9' })).rejects.toMatchObject({ status: 404 });
    expect((await store.openEdition(id))?.editionId).toBe('e1');
  });

  it('does not take the last one that is not archived for the one a page has open', async () => {
    const page = edited(await docOf('e1'));
    await variant();
    await store.changeEdition(id, 'e1', { isArchived: true });
    await expect(store.updateStoryboard(id, page)).rejects.toMatchObject({ status: 400 });
    await expect(store.addVersion(id, newVersion())).rejects.toMatchObject({ status: 400 });
    expect((await docOf('e2')).settings.format.shape).toBe('9:16');
  });

  it('keeps a run in its own variant, though another was edited meanwhile', async () => {
    await add(newVersion());
    const { doc: vertical } = await variant();
    const scenes = [{ id: 'scene-a', title: 'One', shows: '', speech: 'New words.' }];
    const [, made] = await Promise.all([store.updateStoryboard(id, { ...edited(await docOf('e1')), scenes }, NOW, 'e1'), add(newVersion(), 'e2')]);
    expect(made.version.id).toBe('v2');
    expect(made.doc.settings).toEqual(vertical.settings);
    expect(made.doc.scenes).toEqual(scenes);
    expect((await docOf('e1')).versions.map((one) => one.id)).toEqual(['v1']);
    expect((await docOf('e2')).currentVersionId).toBe('v2');
  });

  it('refuses a version based on one of another variant', async () => {
    await add(newVersion());
    await variant();
    expect(await store.addVersion(id, newVersion({ mode: 'look', basedOn: 'v1' }), NOW, undefined, 'e2')).toEqual({ kind: 'unknown-version' });
  });

  it('restores a version in its own variant', async () => {
    await add(newVersion());
    await add(newVersion());
    await variant({ shape: '16:9', start: 'copy' });
    const restored = await store.restoreVersion(id, 'v1', NOW);
    expect(restored).toMatchObject({ kind: 'ok', value: { currentVersionId: 'v1' } });
    expect((await docOf('e2')).currentVersionId).toBe('v3');
  });
});

describe('the look of variants', () => {
  const restyle = async (editionId: string, themeId: 'ocean' | 'model', hasOwnLook?: boolean) => {
    const doc = await docOf(editionId);
    await store.updateStoryboard(id, { ...edited(doc), settings: { ...doc.settings, themeId }, ...(hasOwnLook === undefined ? {} : { hasOwnLook }) }, NOW, editionId);
  };
  const themes = async (...ids: string[]) => Promise.all(ids.map(async (editionId) => (await docOf(editionId)).settings.themeId));

  it('changes in all that share it, and never in one with its own', async () => {
    await variant();
    await variant({ name: 'Bold', shape: '16:9', look: 'own' });
    const [own] = await themes('e3');
    await restyle('e2', 'ocean');
    expect(await themes('e1', 'e2', 'e3')).toEqual(['ocean', 'ocean', own]);
    await restyle('e3', 'model');
    expect(await themes('e1', 'e2', 'e3')).toEqual(['ocean', 'ocean', 'model']);
  });

  it('is not undone by a save the page made before *Use the shared look*, nor written over by one', async () => {
    await variant({ look: 'own' });
    await restyle('e2', 'ocean', true);
    const [shared] = await themes('e1');
    await store.changeEdition(id, 'e2', { hasOwnLook: false });
    // Late: the page still took the look for the own one.
    await restyle('e2', 'ocean', true);
    expect(await themes('e1', 'e2')).toEqual([shared, shared]);
  });

  it('starts an own look as the shared one', async () => {
    await variant();
    await restyle('e1', 'ocean');
    const view = await store.changeEdition(id, 'e2', { hasOwnLook: true });
    expect(view?.editions.map(({ hasOwnLook, look }) => [hasOwnLook, look.themeId])).toEqual([[false, 'ocean'], [true, 'ocean']]);
  });

  it('shares the look of the first variant when none shared one, and leaves archived ones as they are', async () => {
    await variant({ name: 'Old' });
    const [old] = await themes('e2');
    await store.changeEdition(id, 'e2', { isArchived: true });
    await store.changeEdition(id, 'e1', { hasOwnLook: true });
    await restyle('e1', 'ocean');
    const { editions } = await variant({ name: 'Tall' });
    expect(editions.map(({ hasOwnLook, look }) => [hasOwnLook, look.themeId])).toEqual([[false, 'ocean'], [true, old], [false, 'ocean']]);
  });

  it('is read from a file with a copy in each variant, which is kept beside the new one', async () => {
    await variant();
    const { look, editions, ...rest } = JSON.parse(readFileSync(file('storyboard.json'), 'utf8')) as { look: object; editions: { settings: object }[] };
    const old = { ...rest, schema: 2, editions: editions.map((edition) => ({ ...edition, settings: { ...edition.settings, ...look } })) };
    writeFileSync(file('storyboard.json'), JSON.stringify(old), 'utf8');
    const doc = await docOf('e2');
    await store.updateStoryboard(id, { ...edited(doc), name: 'Second' }, NOW, 'e2');
    expect(JSON.parse(readFileSync(file('storyboard.schema2.json'), 'utf8'))).toEqual(old);
    expect(JSON.parse(readFileSync(file('storyboard.json'), 'utf8'))).toMatchObject({ schema: 3, look });
  });
});

describe('changeEdition', () => {
  it('renames, archives and brings back; an archived one can still be read', async () => {
    await variant();
    expect((await store.changeEdition(id, 'e2', { name: 'Phone' }))?.editions[1]?.name).toBe('Phone');
    expect((await store.changeEdition(id, 'e2', { isArchived: true }))?.editions[1]?.isArchived).toBe(true);
    expect((await store.listStoryboards())[0]?.editions).toEqual(['Original']);
    expect((await docOf('e2')).settings.format.shape).toBe('9:16');
    expect((await store.changeEdition(id, 'e2', { isArchived: false }))?.editions[1]?.isArchived).toBe(false);
  });

  it('keeps the last one that is not archived', async () => {
    await variant();
    await store.changeEdition(id, 'e1', { isArchived: true });
    await expect(store.changeEdition(id, 'e2', { isArchived: true })).rejects.toMatchObject({ status: 409 });
    expect((await store.openEdition(id))?.editionId).toBe('e2');
  });
});

describe('deleteVersions', () => {
  const FILES = ['answer', 'project', 'prompt'];
  const note = (versionId: string, text: string) => ({ id: `n-${versionId}`, scope: 'story' as const, versionId, text, at: AT });
  const remove = async (newestId: string, editionId?: string) => {
    const result = await store.deleteVersions(id, newestId, NOW, editionId);
    if (result.kind !== 'ok') throw new Error(result.kind);
    return result.value;
  };

  it('takes the versions of one variant with their files, notes and approvals; a copy in another one stays valid', async () => {
    await add(newVersion({ prompt }));
    const first = await docOf('e1');
    await store.updateStoryboard(id, { ...edited(first), notes: [note('v1', 'Calmer')], approvals: [{ versionId: 'v1', frameId: 'p1', at: AT }] }, NOW);
    await variant({ shape: '16:9', start: 'copy' });
    await add(newVersion({ mode: 'update', basedOn: 'v1', update: { notes: [], fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [] } }), 'e1');
    const other = await docOf('e2');

    const doc = await remove('v3', 'e1');
    expect(doc).toMatchObject({ versions: [], currentVersionId: null, notes: [], approvals: [] });
    expect([doc.name, doc.settings, doc.scenes]).toEqual([first.name, first.settings, first.scenes]);
    for (const part of FILES) expect([existsSync(file(`v1.${part}.json`)), existsSync(file(`v3.${part}.json`)), existsSync(file(`v2.${part}.json`))]).toEqual([false, false, true]);
    expect(await docOf('e2')).toEqual(other);
    expect(other.versions).toMatchObject([{ id: 'v2', copiedFrom: 'v1' }]);
    expect(await store.readVersion(id, 'v2')).toMatchObject({ version: { copiedFrom: 'v1' } });
  });

  it('never gives the number of a deleted version again', async () => {
    await add(newVersion());
    await add(newVersion());
    await remove('v2');
    expect((await add(newVersion())).version.id).toBe('v3');
    await remove('v3');
    expect((await add(newVersion())).version.id).toBe('v4');
  });

  it('drops the marks a page that has not seen it still sends', async () => {
    await add(newVersion());
    const stale = { ...edited(await docOf('e1')), notes: [note('v1', 'Late')], approvals: [{ versionId: 'v1', frameId: 'p1', at: AT }], knownVersionId: 'v1' };
    await remove('v1');
    await add(newVersion());
    await store.updateStoryboard(id, { ...stale, name: 'Renamed' }, NOW);
    expect(await docOf('e1')).toMatchObject({ name: 'Renamed', notes: [], approvals: [], currentVersionId: 'v2' });
  });

  it('deletes nothing when there is a version the page has not shown', async () => {
    await add(newVersion());
    await add(newVersion());
    await expect(store.deleteVersions(id, 'v1', NOW)).rejects.toMatchObject({ status: 409 });
    expect((await docOf('e1')).versions).toHaveLength(2);
    expect(existsSync(file('v1.answer.json'))).toBe(true);
  });

  it('needs the variant when there are several, and knows a missing storyboard', async () => {
    await add(newVersion());
    await variant();
    await expect(store.deleteVersions(id, 'v1', NOW)).rejects.toMatchObject({ status: 400 });
    expect(await store.deleteVersions('none-1a2b3c', 'v1')).toEqual({ kind: 'missing' });
    expect(await store.deleteVersions('../x', 'v1')).toEqual({ kind: 'missing' });
  });
});
