import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import type { StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import * as store from '@/lib/server/storyboards';
import { SCENE_PAGE_CHARS, scenePage, sceneStanding } from '../scene-page';

const scene = (number: number, chars: number): StoryboardScene => ({ id: `scene-${number}`, title: `Scene ${number}`, shows: '', speech: 'a'.repeat(chars) });
const ids = (scenes: readonly StoryboardScene[]) => scenes.map(({ id }) => id);

describe('scenePage', () => {
  it('gives a short script in one page', () => {
    const scenes = [scene(1, 10), scene(2, 10)];
    expect(scenePage(scenes, 1)).toEqual({ scenes, next: null });
  });

  it('breaks after the scene that reaches the limit exactly', () => {
    const half = SCENE_PAGE_CHARS / 2;
    const scenes = [scene(1, half), { ...scene(2, half - 5), shows: 'shown' }, scene(3, 1)];
    const page = scenePage(scenes, 1);
    expect([ids(page.scenes), page.next]).toEqual([['scene-1', 'scene-2'], 3]);
  });

  it('gives a scene that is longer than the limit alone', () => {
    const page = scenePage([scene(1, SCENE_PAGE_CHARS + 1), scene(2, 1)], 1);
    expect([ids(page.scenes), page.next]).toEqual([['scene-1'], 2]);
  });

  it('gives every scene once when it goes on from next', () => {
    const scenes = [1, 2, 3, 4, 5].map((number) => scene(number, SCENE_PAGE_CHARS * 0.4));
    const seen: string[] = [];
    for (let from: number | null = 1; from !== null; ) {
      const page = scenePage(scenes, from);
      seen.push(...ids(page.scenes));
      from = page.next;
    }
    expect(seen).toEqual(ids(scenes));
  });

  it('has nothing to give without scenes', () => {
    expect(scenePage([], 1)).toEqual({ scenes: [], next: null });
  });
});

describe('sceneStanding', () => {
  let root = '';
  let id = '';
  beforeEach(async () => {
    root = mkdtempSync(path.join(os.tmpdir(), 'standing-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    id = (await store.createStoryboard('Parcel', new Date(), undefined, { scenes: PARCEL_SCENES })).id;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });

  const read = async (): Promise<StoryboardDoc> => {
    const doc = await store.readStoryboard(id);
    if (doc === null) throw new Error('no storyboard');
    return doc;
  };
  const addVersion = async () => {
    const { mode, input, costUsd, seconds, scenes } = PARCEL_V1;
    await store.addVersion(id, { mode, input, costUsd, seconds, scenes, answer: PARCEL_ANSWER, project: PARCEL_PROJECT });
  };
  const states = async () => (await sceneStanding(await read()))?.map(({ state }) => state);

  it('says which scenes have no key frames and which no words, without a version', async () => {
    const doc = await read();
    const silent: StoryboardScene = { id: 'scene-silent', title: 'Silent', shows: '', speech: '' };
    const standing = await sceneStanding({ ...doc, scenes: [...doc.scenes.slice(0, 1), silent] });
    expect(standing?.map(({ state }) => state)).toEqual(['no-key-frames', 'no-words']);
  });

  it('says which words changed since the key frames were made', async () => {
    await addVersion();
    const doc = await read();
    await store.editStoryboard(id, () => ({ scenes: doc.scenes.map((one, index) => (index === 0 ? { ...one, speech: `${one.speech} And more.` } : one)) }));
    expect((await states())?.[0]).toBe('script-changed');
    expect((await states())?.[1]).toBe('needs-review');
  });

  it('does not know when the project of the version cannot be read', async () => {
    await addVersion();
    writeFileSync(path.join(root, 'storyboards', id, 'v1.project.json'), 'broken');
    expect(await sceneStanding(await read())).toBeNull();
  });

  it('does not know for a version without a project', async () => {
    const { mode, input, costUsd, seconds, scenes } = PARCEL_V1;
    await store.addVersion(id, { mode, input, costUsd, seconds, scenes, answer: PARCEL_ANSWER, project: null });
    expect(await sceneStanding(await read())).toBeNull();
  });
});
