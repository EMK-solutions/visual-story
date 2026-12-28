import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, KEY_FRAMES_UPDATE_FIXTURE, assembleKeyFrames, withThemePreset, type Project } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as postLook } from '@/app/api/storyboards/[id]/look/route';
import * as store from '@/lib/server/storyboards';
import type { NewVersion, StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import { withNote } from '@/lib/storyboard-notes';
import { POST } from '../route';

/** What happens right after a run has read its variant, once. */
const after = vi.hoisted(() => ({ read: null as (() => Promise<unknown>) | null }));
vi.mock('@/lib/server/storyboards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/storyboards')>();
  return {
    ...actual,
    readEdition: async (...asked: Parameters<typeof actual.readEdition>) => {
      const view = await actual.readEdition(...asked);
      const act = after.read;
      after.read = null;
      await act?.();
      return view;
    },
  };
});

/** Runs with finished answers on the real store, in a folder of its own: where their versions are kept. No model is asked. */
const { parcel } = KEY_FRAMES_FIXTURES;
const PARCEL = JSON.stringify(parcel.answer);
const TEXTS = parcel.segments.map(({ text }) => text);
const SCENES: StoryboardScene[] = [
  { id: 'scene-a', title: 'In the warehouse', shows: '', speech: TEXTS.slice(0, 2).join('\n') },
  { id: 'scene-b', title: 'On the road', shows: '', speech: TEXTS.slice(2).join('\n') },
];
const HALL: StoryboardScene = { id: 'scene-n', title: 'The sorting hall', shows: '', speech: KEY_FRAMES_SCENES_FIXTURE.segments.slice(2, 4).map(({ text }) => text).join('\n') };
const BASE: NewVersion = {
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS }, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset: 'midnight' }], notes: [] } },
  answer: PARCEL,
  project: withThemePreset(assembleKeyFrames(parcel.answer, parcel.segments, 'key-frames').project as Project, 'midnight'),
  costUsd: null,
  seconds: 1,
};

let root = '';
let id = '';
beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), 'agent-editions-'));
  vi.stubEnv('NODE_ENV', 'development');
  // The guides are found when their modules load, so only the storyboards are here.
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  id = (await store.createStoryboard('Parcel')).id;
  await save('e1', { scenes: SCENES });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const docOf = async (editionId: string): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
async function save(editionId: string, over: Partial<StoryboardDoc>): Promise<void> {
  const { name, settings, scenes, notes, approvals } = { ...(await docOf(editionId)), ...over };
  await store.updateStoryboard(id, { name, settings, scenes, notes, approvals }, new Date(), editionId);
}
const run = async (body: Record<string, unknown>) => {
  const response = await POST(new NextRequest('http://localhost/api/storyboard-agent', { method: 'POST', body: JSON.stringify({ storyboardId: id, run: 'answers', source: 'claude-opus-5-6', ...body }) }));
  return { status: response.status, data: (await response.json()) as { error?: string; ok?: boolean } };
};
const versionsOf = async (editionId: string): Promise<string[]> => (await docOf(editionId)).versions.map(({ id: version, mode }) => `${version} ${mode}`);
const TALL = { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' } as const;
const REMAKE = { mode: 'key-frames', sceneIds: ['scene-a', 'scene-b'], basedOn: 'v1', answers: [PARCEL] };

describe('a run is kept in the variant it was planned from', () => {
  it('found by its base version, though the new storyboard has none', async () => {
    await store.addVersion(id, BASE);
    await store.createEdition(id, TALL);
    expect(await run(REMAKE)).toMatchObject({ status: 200, data: { ok: true } });
    expect([await versionsOf('e1'), await versionsOf('e2')]).toEqual([['v1 storyboard', 'v2 storyboard'], []]);
  });

  it('also when that one is archived', async () => {
    await store.addVersion(id, BASE);
    await store.createEdition(id, TALL);
    await store.changeEdition(id, 'e1', { isArchived: true });
    expect((await run(REMAKE)).status).toBe(200);
    expect([await versionsOf('e1'), await versionsOf('e2')]).toEqual([['v1 storyboard', 'v2 storyboard'], []]);
  });

  it('also when another variant is made before it ends', async () => {
    after.read = () => store.createEdition(id, TALL);
    expect((await run({ mode: 'key-frames', answers: [PARCEL] })).status).toBe(200);
    expect([await versionsOf('e1'), await versionsOf('e2')]).toEqual([['v1 storyboard'], []]);
  });

  it('asks which one when nothing says it', async () => {
    await store.createEdition(id, TALL);
    expect(await run({ mode: 'key-frames', answers: [PARCEL] })).toMatchObject({ status: 400, data: { error: expect.stringContaining('several variants') } });
  });
});

describe('what a request holds of another variant', () => {
  /** The words of the request that made a version. */
  const requestOf = async (versionId: string): Promise<string> => {
    const read = await store.readVersion(id, versionId);
    return `${read?.prompt?.system}\n${read?.prompt?.user}`;
  };
  /** The whole request without a variant around it. */
  const plain = async (): Promise<string> => {
    expect((await run({ mode: 'key-frames', editionId: 'e1', answers: [PARCEL] })).status).toBe(200);
    return requestOf((await docOf('e1')).currentVersionId ?? '');
  };

  it('nothing for new visuals: it is the request of a storyboard that has no other variant', async () => {
    await store.addVersion(id, BASE);
    await store.createEdition(id, { ...TALL, name: 'New visuals', shape: '16:9', look: 'own' });
    expect(await run({ mode: 'key-frames', editionId: 'e2', answers: [PARCEL] })).toMatchObject({ status: 200, data: { ok: true } });
    const made = await requestOf('v2');
    expect(made).toBe(await plain());
    expect(made).not.toContain('The key frames to adapt');
  });

  it('the key frames of its source for the same content, with the segments of the run', async () => {
    await store.addVersion(id, BASE);
    await store.createEdition(id, { ...TALL, shape: '16:9', start: 'adapt' });
    expect(await run({ mode: 'key-frames', editionId: 'e2', answers: [PARCEL] })).toMatchObject({ status: 200, data: { ok: true } });
    const made = await requestOf('v2');
    const before = await plain();
    expect(made.startsWith(before)).toBe(true);
    const reference = made.slice(before.length);
    expect(reference).toContain('## The key frames to adapt');
    expect(reference).toContain('"In the warehouse" (segments s1 to s2) is the scene "warehouse" there');
    expect(reference).toContain('"id":"delivery"');
  });

  it('the script alone when its source has no key frames any more', async () => {
    await store.addVersion(id, BASE);
    await store.createEdition(id, { ...TALL, shape: '16:9', start: 'adapt' });
    await store.deleteVersions(id, 'v1', new Date(), 'e1');
    expect((await run({ mode: 'key-frames', editionId: 'e2', answers: [PARCEL] })).status).toBe(200);
    expect(await requestOf('v2')).not.toContain('The key frames to adapt');
  });
});

describe('a copy', () => {
  it('is updated, partly made again and given a new look, and the first variant stays as it was', async () => {
    await store.addVersion(id, BASE);
    const before = await docOf('e1');
    await store.createEdition(id, { ...TALL, name: 'Bold', shape: '16:9', start: 'copy', look: 'own' });

    const [note] = KEY_FRAMES_UPDATE_FIXTURE.request.notes;
    await save('e2', { notes: withNote([], 'v2', { scope: 'frame', target: 'p3' }, note?.text ?? '', new Date()) });
    const update = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.answer, notApplied: [] });
    expect(await run({ mode: 'update', basedOn: 'v2', editionId: 'e2', answers: [update] })).toMatchObject({ status: 200, data: { ok: true } });

    const [first, second] = SCENES;
    if (first === undefined || second === undefined) throw new Error('two scenes');
    await save('e2', { scenes: [first, HALL, second] });
    expect(await run({ mode: 'key-frames', sceneIds: ['scene-n'], basedOn: 'v2', editionId: 'e2', answers: [JSON.stringify(KEY_FRAMES_SCENES_FIXTURE.changes)] })).toMatchObject({ status: 200, data: { ok: true } });

    const { settings } = await docOf('e2');
    await save('e2', { settings: { ...settings, themeId: 'daylight' } });
    const look = await postLook(new NextRequest(`http://localhost/api/storyboards/${id}/look`, { method: 'POST', body: JSON.stringify({ versionId: 'v2' }) }), { params: Promise.resolve({ id }) });
    expect(look.status).toBe(201);

    expect(await versionsOf('e2')).toEqual(['v2 copy', 'v3 update', 'v4 scenes', 'v5 look']);
    const { settings: ownSettings, versions, currentVersionId, notes, approvals } = await docOf('e1');
    expect({ ownSettings, versions, currentVersionId, notes, approvals }).toEqual({ ownSettings: before.settings, versions: before.versions, currentVersionId: 'v1', notes: [], approvals: [] });
  });
});
