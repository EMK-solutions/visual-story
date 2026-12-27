import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KEY_FRAMES_FIXTURES, assembleKeyFrames, type TextChange, type TextStep } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewVersion, StoryboardDoc, StoryboardEdit } from '@/lib/storyboard-doc';

/** Text edits of an author, kept beside the version they were made on (TE). */

type Store = typeof import('../storyboards');

const NOW = new Date('2026-12-27T10:00:00.000Z');
const { parcel } = KEY_FRAMES_FIXTURES;
const input = { schema: 1 as const, made: 'model' as const, format: 'key-frames' as const, script: { segments: parcel.segments.map(({ text }) => text) } };
const projectOf = (answer: Record<string, unknown>) => {
  const { project } = assembleKeyFrames(answer, parcel.segments, 'parcel');
  if (project === null) throw new Error('The answer did not assemble.');
  return project;
};
const newVersion = (patch: Partial<NewVersion> = {}): NewVersion => ({ mode: 'storyboard', input, answer: JSON.stringify(parcel.answer), project: projectOf(parcel.answer), costUsd: 0, seconds: 1, ...patch });

let count = 0;
const step = (change: TextChange): TextStep => ({ id: `t${(count += 1)}`, at: NOW.toISOString(), elementId: 'title', frameId: 'p1', change });
const WORDS = step({ kind: 'words', field: 'text', from: 'From shelf to door', to: 'Shelf to door' });
const BOLD = step({ kind: 'weight', to: 'bold' });
const on = (versionId: string, ...steps: TextStep[]) => ({ versionId, steps });

let tmp = '';
let store: Store;
let id = '';
beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'text-edits-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../storyboards');
  id = (await store.createStoryboard('Parcel', NOW, () => 'aaaaaa')).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const docOf = async (editionId?: string): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, editionId === undefined ? undefined : { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const editOf = ({ name, settings, scenes, notes, approvals }: StoryboardDoc): StoryboardEdit => ({ name, settings, scenes, notes, approvals });
const add = async (patch: Partial<NewVersion> = {}, editionId?: string) => {
  const result = await store.addVersion(id, newVersion(patch), NOW, undefined, editionId);
  if (result.kind !== 'ok') throw new Error(result.kind);
};
const save = async (textEdits: StoryboardEdit['textEdits'], knownVersionId?: string) => {
  const edit = { ...editOf(await docOf()), ...(textEdits === undefined ? {} : { textEdits }), ...(knownVersionId === undefined ? {} : { knownVersionId }) };
  const result = await store.updateStoryboard(id, edit, NOW);
  if (result.kind !== 'ok') throw new Error(result.kind);
};
const titleOf = (project: { story: { elements: { id: string; content: unknown }[] } } | null) => (project?.story.elements.find((one) => one.id === 'title')?.content as { text: string }).text;

describe('text edits in the document', () => {
  it('writes nothing new for a storyboard without any', async () => {
    await add();
    await save(undefined);
    expect(await docOf()).not.toHaveProperty('textEdits');
    expect(readFileSync(path.join(tmp, 'storyboards', id, 'storyboard.json'), 'utf8')).not.toContain('textEdits');
  });

  it('keeps the stored ones when a page does not send the field, and clears them with an empty list', async () => {
    await add();
    await save([on('v1', WORDS)]);
    await save(undefined, 'v1');
    expect((await docOf()).textEdits).toEqual([on('v1', WORDS)]);
    await save([], 'v1');
    expect(await docOf()).not.toHaveProperty('textEdits');
  });

  it('keeps those of a version that the page has not seen', async () => {
    await add();
    await save([on('v1', BOLD)]);
    await add({ mode: 'look', basedOn: 'v1' });
    await save([on('v1', WORDS)], 'v1');
    expect((await docOf()).textEdits).toEqual([on('v1', WORDS), on('v2', BOLD)]);
  });

  it('goes with the versions of a variant that are deleted', async () => {
    await add();
    await save([on('v1', WORDS)]);
    await store.deleteVersions(id, 'v1', NOW);
    expect(await docOf()).not.toHaveProperty('textEdits');
  });
});

describe('reading a version with text edits', () => {
  it('gives the page the original and the steps', async () => {
    await add();
    await save([on('v1', WORDS, BOLD)]);
    const read = await store.readStoredVersion(id, 'v1');
    expect(titleOf(read?.project ?? null)).toBe('From shelf to door');
    expect(read?.answer).toBe(JSON.stringify(parcel.answer));
    expect(read?.textSteps).toEqual([WORDS, BOLD]);
  });

  it('gives a run the words of the author in the project and in the answer, and no look', async () => {
    await add();
    await save([on('v1', WORDS, BOLD)]);
    const read = await store.readVersion(id, 'v1');
    expect(titleOf(read?.project ?? null)).toBe('Shelf to door');
    expect(read?.answer).toContain('Shelf to door');
    expect(read?.project?.story.elements.find((one) => one.id === 'title')?.look?.text).toBeUndefined();
  });

  it('keeps words that only fit with a look of the author out of a run, and lays them over its version', async () => {
    const long = 'From the highest shelf in the oldest warehouse all the way to the blue front door of the customer';
    const LONG = step({ kind: 'words', field: 'text', from: 'From shelf to door', to: long });
    await add();
    await save([on('v1', LONG)]);
    const read = await store.readVersion(id, 'v1');
    expect(titleOf(read?.project ?? null)).toBe('From shelf to door');
    expect(read?.answer).not.toContain(long);
    await add({ mode: 'look', basedOn: 'v1', answer: read?.answer ?? '', project: read?.project ?? null });
    expect((await docOf()).textEdits?.at(-1)).toEqual(on('v2', LONG));
  });
});

describe('text edits of a version made from an edited one', () => {
  it('takes over the looks, and not the words that the new answer has', async () => {
    await add();
    await save([on('v1', WORDS, BOLD)]);
    const edited = await store.readVersion(id, 'v1');
    await add({ mode: 'look', basedOn: 'v1', answer: edited?.answer ?? '', project: edited?.project ?? null });
    expect((await docOf()).textEdits).toEqual([on('v1', WORDS, BOLD), on('v2', BOLD)]);
  });

  it('takes over words written while the run was on', async () => {
    await add();
    await save([on('v1', WORDS)]);
    await add({ mode: 'look', basedOn: 'v1' });
    expect((await docOf()).textEdits?.at(-1)).toEqual(on('v2', WORDS));
  });

  it('starts a new storyboard without any', async () => {
    await add();
    await save([on('v1', WORDS)]);
    await add();
    expect((await docOf()).textEdits).toEqual([on('v1', WORDS)]);
  });

  it('copies them into a variant that starts with a copy', async () => {
    await add();
    await save([on('v1', BOLD)]);
    const view = await store.createEdition(id, { name: 'Copy', from: 'e1', shape: '16:9', start: 'copy', look: 'shared' }, NOW);
    expect(view?.doc.textEdits).toEqual([on('v2', BOLD)]);
    expect((await docOf('e1')).textEdits).toEqual([on('v1', BOLD)]);
  });
});
