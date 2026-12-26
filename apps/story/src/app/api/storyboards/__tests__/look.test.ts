import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { assembleFreeStory, assembleKeyFrames, DRAFT_UPDATE, KEY_FRAMES_FIXTURES, withThemePreset, type Project } from '@visual-flow/story-core';
import { assembleStoryboard } from '@/lib/server/key-frames-story';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_NOTES, MAX_VERSIONS, type NewVersion, type StoryboardDoc, type StoryboardNote, type StoryboardVersion } from '@/lib/storyboard-doc';

/** On the real store, in a folder of its own. */
const mocks = vi.hoisted(() => ({ createChat: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));

const { parcel } = KEY_FRAMES_FIXTURES;
const ANSWER = JSON.stringify(parcel.answer);
const PROJECT = withThemePreset(assembleKeyFrames(parcel.answer, parcel.segments, 'key-frames').project as Project, 'ocean');
const AT = '2026-12-22T10:00:00.000Z';
const VERSION: NewVersion = {
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: parcel.segments.map(({ text }) => text) }, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset: 'ocean' }], notes: [] } },
  answer: ANSWER,
  project: PROJECT,
  prompt: { guideVersion: 'g', system: 'S', user: 'U' },
  costUsd: 0.4,
  seconds: 9,
};
const note = (over: Partial<StoryboardNote> = {}): StoryboardNote => ({ id: 'n-1', scope: 'frame', target: 'p1', versionId: 'v1', text: 'Larger', at: AT, ...over });

let root = '';
let store: typeof import('@/lib/server/storyboards');
let POST: typeof import('../[id]/look/route').POST;
beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), 'look-'));
  vi.stubEnv('NODE_ENV', 'development');
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  vi.resetModules();
  mocks.createChat.mockReset();
  store = await import('@/lib/server/storyboards');
  ({ POST } = await import('../[id]/look/route'));
});
afterEach(() => {
  expect(mocks.createChat).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

const post = async (id: string, body: unknown) => {
  const response = await POST(new NextRequest(`http://localhost/api/storyboards/${id}/look`, { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  return { status: response.status, data: (await response.json()) as { error?: string; doc: StoryboardDoc; version: StoryboardVersion } };
};
/** A storyboard with `version`, the settings in Daylight and Lora, and these marks. */
async function stored(version: NewVersion = VERSION, notes: StoryboardNote[] = [note()], settings: Partial<StoryboardDoc['settings']> = { themeId: 'daylight', font: 'lora' }): Promise<string> {
  const doc = await store.createStoryboard('Parcel');
  await store.addVersion(doc.id, version);
  const saved = await store.updateStoryboard(doc.id, { name: 'Parcel', settings: { ...doc.settings, ...settings }, scenes: [], notes, approvals: [{ versionId: 'v1', frameId: 'p3', at: AT }] });
  if (saved.kind !== 'ok') throw new Error('not saved');
  return doc.id;
}

describe('POST /api/storyboards/[id]/look', () => {
  it('keeps a new version with all notes and approvals, and leaves the base as it was', async () => {
    const marks = [note(), note({ id: 'n-2', scope: 'story', target: undefined, on: { frameId: 'p2', part: { kind: 'element', id: 'parcel' } } })].map((one) => JSON.parse(JSON.stringify(one)) as StoryboardNote);
    const id = await stored(VERSION, marks);
    const { status, data } = await post(id, { versionId: 'v1' });
    expect(status).toBe(201);
    expect(data.version).toMatchObject({ id: 'v2', mode: 'look', basedOn: 'v1', promptFile: null, costUsd: 0 });
    expect(data.doc.currentVersionId).toBe('v2');
    expect(data.doc.notes.slice(0, 2)).toEqual(marks);
    expect(data.doc.notes.slice(2)).toEqual(marks.map((one) => ({ ...one, id: expect.not.stringMatching(/^n-[12]$/), versionId: 'v2' })));
    expect(data.doc.approvals.map(({ versionId, frameId }) => [versionId, frameId])).toEqual([['v1', 'p3'], ['v2', 'p3']]);
    expect((await store.readVersion(id, 'v2'))?.project?.theme?.font).toBe('lora');
    expect(await store.readVersion(id, 'v1')).toMatchObject({ answer: ANSWER, project: { theme: PROJECT.theme } });
  });

  it('keeps the shape and the layouts of a staged storyboard', async () => {
    const staging = { kind: 'stacked', speaker: 'bottom' } as const;
    const layout = { shape: '9:16' as const, scenes: [{ first: 1, last: 4, staging }] };
    const { project } = assembleStoryboard(parcel.answer, parcel.segments, 'key-frames', { layout });
    if (project === null) throw new Error('not assembled');
    const id = await stored({ ...VERSION, input: { ...VERSION.input, layout }, project: withThemePreset(project, 'ocean') });
    const { status, data } = await post(id, { versionId: 'v1' });
    expect(status).toBe(201);
    expect(data.version.input.layout).toEqual(layout);
    const kept = (await store.readVersion(id, 'v2'))?.project;
    expect(kept?.frame).toEqual(project.frame);
    expect(kept?.story.snapshots.map((snapshot) => snapshot.staging)).toEqual(Array(4).fill(staging));
  });

  it('gives an animated draft the look too: it stays a draft, with its notes and approvals', async () => {
    const { project } = assembleFreeStory(DRAFT_UPDATE.answer, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false });
    if (project === null) throw new Error('not assembled');
    const input: NewVersion['input'] = { ...VERSION.input, format: 'v3', script: { segments: DRAFT_UPDATE.segments.map(({ text }) => text) } };
    const id = await stored({ ...VERSION, mode: 'animated', input, answer: JSON.stringify(DRAFT_UPDATE.answer), project: withThemePreset(project, 'ocean') });
    const { status, data } = await post(id, { versionId: 'v1' });
    expect(status).toBe(201);
    expect(data.version).toMatchObject({ id: 'v2', mode: 'look', basedOn: 'v1', input: { format: 'v3' } });
    expect(data.doc.notes.map(({ versionId, target, text }) => [versionId, target, text])).toEqual([['v1', 'p1', 'Larger'], ['v2', 'p1', 'Larger']]);
    expect(data.doc.approvals.map(({ versionId, frameId }) => [versionId, frameId])).toEqual([['v1', 'p3'], ['v2', 'p3']]);
    expect((await store.readVersion(id, 'v2'))?.project?.story.transitions).toEqual(project.story.transitions);
  });

  it('refuses the look it has and a body that is none', async () => {
    const same = await stored(VERSION, [], { themeId: 'ocean', font: 'inter' });
    expect(await post(same, { versionId: 'v1' })).toEqual({ status: 400, data: { error: 'This storyboard has these colours and this font already.' } });
    expect(await post(same, { versionId: '1' })).toEqual({ status: 400, data: { error: 'The version is not valid.' } });
    expect((await store.readStoryboard(same))?.versions).toHaveLength(1);
  });

  it('answers 404 for a storyboard or a version that is not there', async () => {
    expect(await post('parcel-1a2b3c', { versionId: 'v1' })).toEqual({ status: 404, data: { error: 'No such storyboard.' } });
    expect(await post(await stored(), { versionId: 'v7' })).toEqual({ status: 404, data: { error: 'No such version.' } });
  });

  it('answers 409 when the copies of the notes do not fit', async () => {
    const id = await stored(VERSION, Array.from({ length: MAX_NOTES }, (_, index) => note({ id: `n-${index}` })));
    expect(await post(id, { versionId: 'v1' })).toEqual({ status: 409, data: { error: 'This storyboard has too many notes to copy those of version v1. Delete some first.' } });
    expect((await store.readStoryboard(id))?.versions).toHaveLength(1);
  });

  it('answers 500 without details when the project is no valid story', async () => {
    const id = await stored();
    const real = store.addVersion;
    vi.resetModules();
    vi.doMock('@/lib/server/storyboards', () => ({ ...store, addVersion: (...args: Parameters<typeof real>) => real(args[0], { ...args[1], project: { story: 'secret' } }, args[2], args[3]) }));
    ({ POST } = await import('../[id]/look/route'));
    vi.doUnmock('@/lib/server/storyboards');
    expect(await post(id, { versionId: 'v1' })).toEqual({ status: 500, data: { error: 'The new look could not be saved.' } });
    expect((await store.readStoryboard(id))?.versions).toHaveLength(1);
  });

  it('answers 409 with 200 versions', async () => {
    const id = await stored();
    const doc = (await store.readStoryboard(id)) as StoryboardDoc;
    const [first] = doc.versions as [StoryboardVersion];
    const versions = Array.from({ length: MAX_VERSIONS }, (_, index) => ({ ...first, id: `v${index + 1}`, answerFile: `v${index + 1}.answer.json`, projectFile: `v${index + 1}.project.json`, promptFile: null }));
    const { writeFileSync, readdirSync } = await import('node:fs');
    const file = readdirSync(root, { recursive: true, encoding: 'utf8' }).find((name) => name.includes(id) && path.basename(name) === 'storyboard.json');
    if (file === undefined) throw new Error('no document');
    writeFileSync(path.join(root, file), JSON.stringify({ ...doc, versions }));
    const { status, data } = await post(id, { versionId: 'v1' });
    expect(status).toBe(409);
    expect(data.error).toMatch(/^This storyboard has 200 versions/);
  });
});
