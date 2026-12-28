import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beyondSlidesStory } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type NewVersion, type StoryboardDoc, type StoryboardEdit, type StoryboardScene } from '@/lib/storyboard-doc';

type Store = typeof import('../storyboards');

const NOW = new Date('2026-12-28T10:00:00.000Z');
const AT = NOW.toISOString();
const input = { schema: 1 as const, made: 'model' as const, format: 'key-frames' as const, script: { segments: ['One.'] } };
const newVersion = (): NewVersion => ({ mode: 'storyboard', input, answer: '{"scenes":[]}', project: beyondSlidesStory(), costUsd: 0.5, seconds: 4 });
const scene: StoryboardScene = { id: 'scene-1', title: 'Opening', shows: 'A chart', speech: 'One.' };
const goal = { audience: 'Leads', takeaway: 'Grow', purpose: 'Decide' };

let tmp = '';
let store: Store;
let id = '';
const file = () => path.join(tmp, 'storyboards', id, 'storyboard.json');
const fileText = () => readFileSync(file(), 'utf8');

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'edit-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../storyboards');
  id = (await store.createStoryboard('Plain', NOW, () => 'aaaaaa')).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const docOf = async (editionId?: string): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const edit = async (change: (doc: StoryboardDoc) => Partial<StoryboardEdit>, editionId?: string): Promise<StoryboardDoc> => {
  const result = await store.editStoryboard(id, change, NOW, editionId);
  if (result.kind !== 'ok') throw new Error(result.kind);
  return result.value;
};
const withGoal = (doc: StoryboardDoc): Partial<StoryboardEdit> => ({ settings: { ...doc.settings, goal } });
const vertical = async (look: 'shared' | 'own') => {
  await store.createEdition(id, { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look }, NOW);
};

describe('editStoryboard', () => {
  it('changes the name and keeps everything else', async () => {
    const added = await store.addVersion(id, newVersion(), NOW);
    expect(added.kind).toBe('ok');
    await edit(() => ({
      scenes: [scene],
      notes: [{ id: 'n-1', scope: 'story', versionId: 'v1', text: 'Calmer', at: AT }],
      approvals: [{ versionId: 'v1', frameId: 'p1', at: AT }],
      textEdits: [{ versionId: 'v1', steps: [{ id: 't-1', at: AT, elementId: 'title', frameId: 'p1', change: { kind: 'align', to: 'left' } }] }],
    }));
    const before = await docOf();
    expect(before.textEdits).toHaveLength(1);

    const after = await edit(() => ({ name: 'Renamed' }));
    expect(after).toEqual({ ...before, name: 'Renamed' });
    expect(await docOf()).toEqual(after);
  });

  it('keeps both of two changes that start together', async () => {
    await Promise.all([edit(() => ({ name: 'Renamed' })), edit(withGoal)]);
    const doc = await docOf();
    expect([doc.name, doc.settings.goal]).toEqual(['Renamed', goal]);
  });

  it('leaves a version that is added at the same time current', async () => {
    await Promise.all([store.addVersion(id, newVersion(), NOW), edit(() => ({ name: 'Renamed' }))]);
    const doc = await docOf();
    expect([doc.name, doc.currentVersionId, doc.versions.length]).toEqual(['Renamed', 'v1', 1]);
  });

  it('passes on what the change throws, saves nothing and works the next time', async () => {
    const before = fileText();
    const failing = store.editStoryboard(id, () => {
      throw new Error('No such scene.');
    });
    await expect(failing).rejects.toThrow('No such scene.');
    expect(fileText()).toBe(before);
    expect((await edit(() => ({ name: 'Renamed' }))).name).toBe('Renamed');
  });

  it.each(['missing-bbbbbb', '../nowhere'])('answers missing for %s without running the change', async (unknown) => {
    const change = vi.fn(() => ({ name: 'Renamed' }));
    expect(await store.editStoryboard(unknown, change, NOW)).toEqual({ kind: 'missing' });
    expect(change).not.toHaveBeenCalled();
  });

  it('refuses a change with wrong content and writes nothing', async () => {
    const before = fileText();
    await expect(store.editStoryboard(id, () => ({ scenes: [{ ...scene, title: 'x'.repeat(201) }] }), NOW)).rejects.toThrow();
    expect(fileText()).toBe(before);
  });
});

describe('editStoryboard with two variants', () => {
  beforeEach(async () => {
    await edit(() => ({ scenes: [scene] }));
  });

  it('needs the name of the variant', async () => {
    await vertical('shared');
    await expect(store.editStoryboard(id, () => ({ name: 'Renamed' }), NOW)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('several variants') });
    expect((await docOf('e1')).name).toBe('Plain');
  });

  it('keeps a scene layout in its variant and new words in both', async () => {
    await vertical('shared');
    await edit((doc) => ({ scenes: doc.scenes.map((each) => ({ ...each, speech: 'Two.', staging: { kind: 'content' } })) }), 'e2');
    expect((await docOf('e1')).scenes).toEqual([{ ...scene, speech: 'Two.' }]);
    expect((await docOf('e2')).scenes).toEqual([{ ...scene, speech: 'Two.', staging: { kind: 'content' } }]);
  });

  it('writes a colour into the shared look', async () => {
    await vertical('shared');
    await edit((doc) => ({ settings: { ...doc.settings, themeId: 'model' } }), 'e2');
    expect([(await docOf('e1')).settings.themeId, (await docOf('e2')).settings.themeId]).toEqual(['model', 'model']);
  });

  it('writes a colour into a look of its own only', async () => {
    await vertical('own');
    await edit((doc) => ({ settings: { ...doc.settings, themeId: 'model' } }), 'e2');
    expect([(await docOf('e1')).settings.themeId, (await docOf('e2')).settings.themeId]).toEqual([DEFAULT_STORYBOARD_SETTINGS.themeId, 'model']);
  });
});

describe('createStoryboard with content', () => {
  const settings = { ...DEFAULT_STORYBOARD_SETTINGS, goal, themeId: 'model' as const };

  it('starts with the settings and scenes, and reads back equal', async () => {
    const doc = await store.createStoryboard('Filled', NOW, () => 'bbbbbb', { settings, scenes: [scene, { ...scene, id: 'scene-2', staging: { kind: 'content' } }] });
    expect(doc.settings).toEqual(settings);
    expect(await store.readStoryboard(doc.id)).toEqual(doc);
  });

  it('refuses wrong scenes and leaves no folder', async () => {
    await expect(store.createStoryboard('Wrong', NOW, () => 'cccccc', { scenes: [scene, scene] })).rejects.toThrow();
    expect(readdirSync(path.join(tmp, 'storyboards'))).toEqual([id]);
    expect(existsSync(path.join(tmp, 'storyboards', 'wrong-cccccc'))).toBe(false);
  });
});
