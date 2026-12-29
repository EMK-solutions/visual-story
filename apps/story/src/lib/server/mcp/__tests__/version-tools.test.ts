import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARCEL_ANSWER, PARCEL_SCENES, PARCEL_SEGMENTS, PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import { checkKeyFramesAnswer } from '@/lib/server/key-frames-story';
import * as store from '@/lib/server/storyboards';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

const ORIGIN = 'http://localhost:3001';
const PARCEL_LIMIT = 6_000;

useTempStudio();

let mcp: McpTestClient;
let id = '';
beforeEach(async () => {
  mcp = await connectMcp();
  id = (await store.createStoryboard('Parcel', new Date(), undefined, { scenes: PARCEL_SCENES })).id;
});
afterEach(() => mcp.close());

const segments = PARCEL_SEGMENTS.map((text, index) => ({ id: `s${index + 1}`, text }));
const { project: PROJECT } = checkKeyFramesAnswer(PARCEL_ANSWER, segments, 'parcel');

async function keep(editionId?: string, project: unknown = PROJECT): Promise<void> {
  const { mode, input, costUsd, seconds } = PARCEL_V1;
  const kept = await store.addVersion(id, { mode, input, costUsd, seconds, answer: PARCEL_ANSWER, project }, new Date(), undefined, editionId);
  expect(kept.kind).toBe('ok');
}
const get = (more: Record<string, unknown> = {}) => mcp.call('get_version', { storyboardId: id, ...more });

describe('get_version', () => {
  it('gives the current version in words, in a short answer', async () => {
    await keep();
    const answer = await get();
    expect(answer.data).toMatchObject({
      storyboardId: id,
      versionId: 'v1',
      isCurrent: true,
      holds: 'key frames',
      scenes: [{ number: 1, frames: [{ id: 'p1', place: '1.1' }, { id: 'p2', place: '1.2' }] }, { number: 2 }],
      link: `${ORIGIN}/create?id=${id}&step=4`,
    });
    expect(answer.data).not.toHaveProperty('nextScene');
    expect(answer.text.length).toBeLessThan(PARCEL_LIMIT);
  });

  it('gives an older version by its id, and goes on from a scene', async () => {
    await keep();
    await keep();
    expect((await get()).data).toMatchObject({ versionId: 'v2', isCurrent: true });
    const { data } = await get({ versionId: 'v1', fromScene: 2 });
    expect(data).toMatchObject({ versionId: 'v1', isCurrent: false, scenes: [{ number: 2 }] });
    expect(data).not.toHaveProperty('made');
  });

  it('finds the variant of a version, and asks for one when nothing says it', async () => {
    await keep();
    await store.createEdition(id, { name: 'Short', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' });
    await keep('e2');
    expect((await get({ versionId: 'v2' })).data).toMatchObject({ versionId: 'v2', isCurrent: true, link: `${ORIGIN}/create?id=${id}&edition=e2&step=4` });
    expect((await get({ versionId: 'v1' })).data.link).toBe(`${ORIGIN}/create?id=${id}&edition=e1&step=4`);
    expect((await get({ editionId: 'e2' })).data.versionId).toBe('v2');
    expect((await get()).text).toContain('Give editionId: e1 "Original"');
    expect(await get({ editionId: 'e1', versionId: 'v2' })).toMatchObject({ isError: true, text: 'No such version.' });
  });

  it('says what is missing', async () => {
    expect(await get()).toMatchObject({ isError: true, text: 'The storyboard has no version yet. Make key frames first.' });
    expect(await get({ versionId: 'v7' })).toMatchObject({ isError: true, text: 'No such version.' });
    expect((await get({ versionId: 'seven' })).text).toContain('Not a version id, like v1.');
    expect(await get({ storyboardId: 'none-abcdef' })).toMatchObject({ isError: true, text: 'No such storyboard.' });
    await keep();
    expect(await get({ fromScene: 3 })).toMatchObject({ isError: true, text: 'The version has 2 scenes.' });
    await keep(undefined, null);
    expect(await get()).toMatchObject({ isError: true, text: 'Version v2 has no pictures.' });
  });

  it('gives no path when a file cannot be read', async () => {
    await keep();
    writeFileSync(path.join(process.cwd(), 'storyboards', id, 'v1.project.json'), 'broken');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await get()).toMatchObject({ isError: true, text: 'The storyboard could not be read.' });
  });
});
