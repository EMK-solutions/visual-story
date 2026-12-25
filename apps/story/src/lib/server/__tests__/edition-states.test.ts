import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1, HALL_SCENE } from '@/components/create/__tests__/parcel-versions';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { editionStates } from '../edition-states';
import * as store from '../storyboards';

let root = '';
let id = '';
beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), 'edition-states-'));
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  id = (await store.createStoryboard('Parcel')).id;
  await save(PARCEL_SCENES);
  const { mode, input, costUsd, seconds, scenes } = PARCEL_V1;
  await store.addVersion(id, { mode, input, costUsd, seconds, scenes, answer: PARCEL_ANSWER, project: PARCEL_PROJECT });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

async function save(scenes: StoryboardScene[], editionId = 'e1'): Promise<void> {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  const { name, settings, notes, approvals } = doc;
  await store.updateStoryboard(id, { name, settings, scenes, notes, approvals }, new Date(), editionId);
}
const counts = async () => (await editionStates(id))?.map(({ id: edition, outdated }) => [edition, outdated]);

describe('editionStates', () => {
  it('says which key frames do not have the look of now: all that share it, and no variant with its own', async () => {
    const looks = async () => (await editionStates(id))?.map(({ isLookNew }) => isLookNew);
    await store.createEdition(id, { name: 'Same', from: 'e1', shape: '16:9', start: 'copy', look: 'shared' });
    await store.createEdition(id, { name: 'Own', from: 'e1', shape: '16:9', start: 'copy', look: 'own' });
    await store.createEdition(id, { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    const before = await looks();
    expect(before?.[3]).toBeNull();
    const doc = await store.readStoryboard(id, { editionId: 'e1' });
    if (doc === null) throw new Error('no storyboard');
    const { name, settings, scenes, notes, approvals } = doc;
    await store.updateStoryboard(id, { name, settings: { ...settings, style: { presetId: 'editorial' } }, scenes, notes, approvals }, new Date(), 'e1');
    expect(await looks()).toEqual([true, true, before?.[2], null]);
  });

  it('counts the scenes that a change of the script made old, in every variant with key frames', async () => {
    await store.createEdition(id, { name: 'Bold', from: 'e1', shape: '16:9', start: 'copy', look: 'shared' });
    await store.createEdition(id, { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    expect(await counts()).toEqual([['e1', 0], ['e2', 0], ['e3', null]]);
    const [first, ...rest] = PARCEL_SCENES;
    if (first === undefined) throw new Error('a scene');
    await save([{ ...first, speech: `${first.speech} And more.` }, HALL_SCENE, ...rest]);
    expect(await counts()).toEqual([['e1', 2], ['e2', 2], ['e3', null]]);
    await save(rest);
    expect(await counts()).toEqual([['e1', 1], ['e2', 1], ['e3', null]]);
  });

  it('counts them for an animated draft too', async () => {
    const { input, costUsd, seconds, scenes } = PARCEL_V1;
    await store.addVersion(id, { mode: 'animated', input: { ...input, format: 'v3' }, costUsd, seconds, scenes, answer: PARCEL_ANSWER, project: PARCEL_PROJECT });
    expect((await editionStates(id))?.map(({ keyFramesId, outdated }) => [keyFramesId, outdated])).toEqual([['v2', 0]]);
    await save([...PARCEL_SCENES, HALL_SCENE]);
    expect(await counts()).toEqual([['e1', 1]]);
  });

  it('still counts the others when the files of one cannot be read', async () => {
    await store.createEdition(id, { name: 'Bold', from: 'e1', shape: '16:9', start: 'copy', look: 'shared' });
    writeFileSync(path.join(root, 'storyboards', id, 'v2.project.json'), 'broken');
    expect(await counts()).toEqual([['e1', 0], ['e2', null]]);
  });

  it('gives null for a storyboard that is not there', async () => {
    expect(await editionStates('no-such-1a2b3c')).toBeNull();
  });
});
