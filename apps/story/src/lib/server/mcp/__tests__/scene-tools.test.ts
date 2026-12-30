import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as store from '@/lib/server/storyboards';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

const ORIGIN = 'http://localhost:3001';

useTempStudio();

let mcp: McpTestClient;
let id: string;
beforeEach(async () => {
  mcp = await connectMcp();
  id = (await store.createStoryboard('Sales')).id;
});
afterEach(() => mcp.close());

const docOf = async (editionId?: string): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const call = (name: string, args: Record<string, unknown>) => mcp.call(name, { storyboardId: id, ...args });
const addThree = async (): Promise<string[]> => {
  const { data } = await call('add_scenes', { scenes: [{ title: 'One', shows: 'A chart', speech: 'Sales went up.' }, { title: 'Two' }, {}] });
  return data.added as string[];
};

describe('add_scenes', () => {
  it('adds scenes, empty fields allowed, and answers without their texts', async () => {
    const answer = await call('add_scenes', { scenes: [{ title: 'One', speech: 'Sales went up.' }, {}] });
    const added = answer.data.added as string[];
    expect(answer.data).toMatchObject({ storyboardId: id, link: `${ORIGIN}/create?id=${id}&step=2`, scenes: [{ id: added[0], position: 1, title: 'One', words: 3 }, { id: added[1], position: 2, title: '' }] });
    expect(answer.text).not.toContain('speech');
    expect((await docOf()).scenes.map((scene) => scene.id)).toEqual(added);
  });

  it('names a share in a layout and a title over the limit', async () => {
    const share = await call('add_scenes', { scenes: [{ layout: { kind: 'beside', side: 'left', share: 60 } }] });
    expect([share.isError, share.text]).toEqual([true, expect.stringContaining('share')]);
    const long = await call('add_scenes', { scenes: [{ title: 'x'.repeat(201) }] });
    expect([long.isError, long.text]).toEqual([true, expect.stringContaining('scenes.0.title')]);
    expect((await docOf()).scenes).toEqual([]);
  });

  it('saves a line that starts with > and warns about it', async () => {
    const { data } = await call('add_scenes', { scenes: [{ speech: '> Not spoken\nSales went up.' }] });
    expect(data.scenes).toMatchObject([{ warnings: expect.arrayContaining([expect.stringContaining('> Not spoken')]) }]);
    expect((await docOf()).scenes[0]?.speech).toBe('> Not spoken\nSales went up.');
  });
});

describe('update_scene', () => {
  it('keeps both of two changes that run at once on different fields', async () => {
    const [first] = await addThree();
    await Promise.all([call('update_scene', { sceneId: first, title: 'Start' }), call('update_scene', { sceneId: first, speech: 'Sales fell.' })]);
    expect((await docOf()).scenes[0]).toMatchObject({ title: 'Start', shows: 'A chart', speech: 'Sales fell.' });
  });

  it('moves a scene and answers with it', async () => {
    const [first, second, third] = await addThree();
    const answer = await call('update_scene', { sceneId: first, position: 3 });
    expect(answer.data).toMatchObject({ scene: { id: first, position: 3, title: 'One' }, link: `${ORIGIN}/create?id=${id}&step=2` });
    expect(answer.text).not.toContain('speech');
    expect((await docOf()).scenes.map((scene) => scene.id)).toEqual([second, third, first]);
  });

  it('refuses a wrong scene id and a call without a field', async () => {
    const [first] = await addThree();
    expect((await call('update_scene', { sceneId: 'scene-none', title: 'T' })).text).toBe('No scene "scene-none" in the script. Call get_storyboard for the ids.');
    expect((await call('update_scene', { sceneId: first })).text).toBe('Give at least one field to change: title, shows, speech, layout or position.');
    expect((await mcp.call('update_scene', { storyboardId: 'no-such-1a2b3c', sceneId: first, title: 'T' })).text).toBe('No such storyboard.');
  });
});

describe('delete_scenes', () => {
  it('leaves all scenes when one id is wrong', async () => {
    const [first] = await addThree();
    expect((await call('delete_scenes', { sceneIds: [first, 'scene-none'] })).text).toBe('Not in the script: scene-none. Nothing was deleted.');
    expect((await call('delete_scenes', { sceneIds: [first, first] })).text).toContain('Each scene id once.');
    expect((await docOf()).scenes).toHaveLength(3);
  });

  it('deletes and answers with the scenes that are left', async () => {
    const [first, second, third] = await addThree();
    const answer = await call('delete_scenes', { sceneIds: [first, third] });
    expect(answer.data.scenes).toMatchObject([{ id: second, position: 1 }]);
    expect(answer.text).not.toContain('speech');
  });
});

describe('several variants', () => {
  it('changes the words in both and the layout in one', async () => {
    const [first] = await addThree();
    await store.createEdition(id, { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    expect((await call('update_scene', { sceneId: first, title: 'T' })).text).toContain('several variants');
    const answer = await call('update_scene', { editionId: 'e2', sceneId: first, speech: 'Sales fell.', layout: { kind: 'speaker' } });
    expect(answer.data.link).toBe(`${ORIGIN}/create?id=${id}&edition=e2&step=2`);
    const [one, two] = [await docOf('e1'), await docOf('e2')];
    expect([one.scenes[0]?.speech, two.scenes[0]?.speech]).toEqual(['Sales fell.', 'Sales fell.']);
    expect(one.scenes[0]).not.toHaveProperty('staging');
    expect(two.scenes[0]?.staging).toEqual({ kind: 'speaker' });
  });
});
