import { STYLE_IDS } from '@/lib/guide-presets';
import * as store from '@/lib/server/storyboards';
import { DEFAULT_STORYBOARD_NAME, DEFAULT_STORYBOARD_SETTINGS, type StoryboardDoc } from '@/lib/storyboard-doc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

const ORIGIN = 'http://localhost:3001';
const NAME_FAULT = 'The name must be 1 to 120 characters.';

useTempStudio();

let mcp: McpTestClient;
beforeEach(async () => {
  mcp = await connectMcp();
});
afterEach(() => mcp.close());

const docOf = async (id: string, editionId?: string): Promise<StoryboardDoc> => {
  const doc = await store.readStoryboard(id, { editionId });
  if (doc === null) throw new Error('no storyboard');
  return doc;
};
const newId = async (): Promise<string> => (await mcp.call('create_storyboard', { name: 'Sales' })).data.storyboardId as string;

describe('create_storyboard', () => {
  it('makes a storyboard with only defaults', async () => {
    const { data } = await mcp.call('create_storyboard');
    const id = data.storyboardId as string;
    expect(data).toMatchObject({ brief: { name: DEFAULT_STORYBOARD_NAME, style: { presetId: 'business' }, colours: 'midnight' }, scenes: [], link: `${ORIGIN}/create?id=${id}&step=1` });
    const doc = await docOf(id);
    expect([doc.settings, doc.scenes]).toEqual([DEFAULT_STORYBOARD_SETTINGS, []]);
  });

  it('saves name, brief and three scenes in one call', async () => {
    const answer = await mcp.call('create_storyboard', {
      name: '  Support  ',
      brief: { goal: { audience: 'Team leads' }, colours: 'ocean', format: { shape: '9:16' } },
      scenes: [{ title: 'One', speech: 'Answer within an hour.' }, { title: 'Two' }, {}],
    });
    const id = answer.data.storyboardId as string;
    expect(answer.data.link).toBe(`${ORIGIN}/create?id=${id}&step=2`);
    expect(answer.text).not.toContain('speech');
    const doc = await docOf(id);
    expect(doc).toMatchObject({ name: 'Support', settings: { goal: { audience: 'Team leads', takeaway: '' }, themeId: 'ocean', format: { shape: '9:16' } } });
    expect(doc.scenes).toMatchObject([{ title: 'One', speech: 'Answer within an hour.' }, { title: 'Two' }, { title: '' }]);
    expect(answer.data.scenes).toMatchObject(doc.scenes.map(({ id: sceneId }) => ({ id: sceneId })));
  });

  it('leaves no storyboard behind when a scene is wrong', async () => {
    const answer = await mcp.call('create_storyboard', { name: 'Sales', scenes: [{}, { title: 'x'.repeat(201) }] });
    expect([answer.isError, answer.text]).toEqual([true, expect.stringContaining('scenes.1.title')]);
    expect(await store.listStoryboards()).toEqual([]);
  });

  it.each(['x'.repeat(121), '   '])('refuses the name "%s"', async (name) => {
    expect((await mcp.call('create_storyboard', { name })).text).toContain(NAME_FAULT);
  });

  it('names the known styles, the speaker alone and a misspelt field', async () => {
    const style = await mcp.call('create_storyboard', { brief: { style: { presetId: 'comic' } } });
    for (const id of STYLE_IDS) expect(style.text).toContain(id);
    expect((await mcp.call('create_storyboard', { brief: { format: { layout: { kind: 'speaker' } } } })).text).toContain('The usual layout of a story cannot be the speaker alone');
    expect((await mcp.call('create_storyboard', { brief: { colors: 'ocean' } })).text).toContain('colors');
    expect(await store.listStoryboards()).toEqual([]);
  });
});

describe('set_brief', () => {
  it('changes the name and one goal field and answers with the brief', async () => {
    const id = await newId();
    const answer = await mcp.call('set_brief', { storyboardId: id, name: 'Support', goal: { takeaway: 'Fast' } });
    expect(answer.data).toMatchObject({ storyboardId: id, brief: { name: 'Support', goal: { audience: '', takeaway: 'Fast' } }, link: `${ORIGIN}/create?id=${id}&step=1` });
    expect((await docOf(id)).name).toBe('Support');
  });

  it('refuses a call without a field', async () => {
    const id = await newId();
    const before = (await docOf(id)).updatedAt;
    for (const change of [{}, { goal: {} }, { style: {}, format: {} }]) {
      expect((await mcp.call('set_brief', { storyboardId: id, ...change })).text).toBe('Give at least one field to change: name, goal, style, pace, colours, font or format.');
    }
    expect((await docOf(id)).updatedAt).toBe(before);
  });

  it('makes a storyboard from an empty list of scenes', async () => {
    expect((await mcp.call('create_storyboard', { name: 'Empty', scenes: [] })).data).toMatchObject({ scenes: [] });
  });

  it('holds together with add_scenes that runs at once', async () => {
    const id = await newId();
    await Promise.all([mcp.call('set_brief', { storyboardId: id, colours: 'forest' }), mcp.call('add_scenes', { storyboardId: id, scenes: [{ title: 'One' }] })]);
    const doc = await docOf(id);
    expect([doc.settings.themeId, doc.scenes.length]).toEqual(['forest', 1]);
  });

  it('gives a colour to both variants with the shared look, else to one, and the format to one', async () => {
    const id = await newId();
    await store.createEdition(id, { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    expect((await mcp.call('set_brief', { storyboardId: id, colours: 'ocean' })).text).toContain('several variants');

    const shared = await mcp.call('set_brief', { storyboardId: id, editionId: 'e2', colours: 'ocean', format: { layout: { kind: 'stacked', speaker: 'top' } } });
    expect(shared.data.link).toBe(`${ORIGIN}/create?id=${id}&edition=e2&step=1`);
    let [one, two] = [await docOf(id, 'e1'), await docOf(id, 'e2')];
    expect([one.settings.themeId, two.settings.themeId]).toEqual(['ocean', 'ocean']);
    expect([one.settings.format.staging.kind, two.settings.format.staging.kind]).toEqual(['content', 'stacked']);

    await store.changeEdition(id, 'e2', { hasOwnLook: true });
    await mcp.call('set_brief', { storyboardId: id, editionId: 'e2', colours: 'sunset' });
    [one, two] = [await docOf(id, 'e1'), await docOf(id, 'e2')];
    expect([one.settings.themeId, two.settings.themeId]).toEqual(['ocean', 'sunset']);
  });
});
