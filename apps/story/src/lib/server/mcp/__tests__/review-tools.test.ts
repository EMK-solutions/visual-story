import { DRAFT_UPDATE } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as store from '@/lib/server/storyboards';
import { checkV3Value } from '@/lib/server/v3-story';
import { noteAt } from '@/lib/storyboard-notes';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';
import { keepParcel, makeParcelStory, PARCEL_ANSWER } from './parcel-story';

const ORIGIN = 'http://localhost:3001';

vi.mock('@/lib/server/storyboards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/storyboards')>();
  return { ...actual, readVersion: vi.fn(actual.readVersion) };
});

useTempStudio();

let mcp: McpTestClient;
let id = '';
beforeEach(async () => {
  mcp = await connectMcp();
  id = (await makeParcelStory()).id;
  await keepParcel(id);
});
afterEach(() => mcp.close());

const read = async (editionId?: string) => (await store.readStoryboard(id, editionId ? { editionId } : {}))!;
const call = (name: string, args: Record<string, unknown> = {}) => mcp.call(name, { storyboardId: id, versionId: 'v1', ...args });
const link = `step=4`;

describe('add_notes', () => {
  it('writes notes and answers the newest of them', async () => {
    const answer = await call('add_notes', {
      notes: [
        { scope: 'story', text: 'Warmer' },
        { scope: 'frame', target: 'p2', text: 'Larger parcel' },
      ],
    });
    const { added } = answer.data as { added: string[] };
    expect((await read()).notes.map(({ id: noteId }) => noteId)).toEqual(added);
    expect(answer.data).toMatchObject({ storyboardId: id, versionId: 'v1', notes: { total: 2, newest: [{ id: added[1], target: 'p2' }, { id: added[0] }] } });
    expect(answer.data.link).toBe(`${ORIGIN}/create?id=${id}&${link}`);
  });

  it('takes the id of the script scene for a note on a scene, and keeps the id of the version', async () => {
    const answer = await call('add_notes', { notes: [{ scope: 'scene', target: 'scene-2', text: 'Calmer' }] });
    expect(answer.data.notes).toMatchObject({ newest: [{ scope: 'scene', target: 'delivery' }] });
    expect((await read()).notes).toMatchObject([{ scope: 'scene', target: 'delivery' }]);
    expect((await call('add_notes', { notes: [{ scope: 'scene', target: 'scene-9', text: 'x' }] })).text).toContain('"scene-9" is no scene of version v1.');
    expect((await call('add_notes', { notes: [{ scope: 'frame', target: 'scene-2', text: 'x' }] })).isError).toBe(true);
  });

  it('writes the note of a block where the page looks for it, one only', async () => {
    const { blocks } = (await mcp.call('get_version', { storyboardId: id })).data as { blocks: { id: string }[] };
    const target = blocks[0]!.id;
    const answer = await call('add_notes', { notes: [{ scope: 'block', target, text: 'Rounder' }] });
    const note = noteAt((await read()).notes, 'v1', { scope: 'block', target });
    expect(answer.data.added).toEqual([note?.id]);
    expect((await call('add_notes', { notes: [{ scope: 'block', target, text: 'Again' }] })).text).toContain(`has a note already (${note?.id}).`);
    expect((await read()).notes).toHaveLength(1);
  });

  it('writes notes on an animated draft, a block too', async () => {
    const project = checkV3Value(DRAFT_UPDATE.answer, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false }).project;
    const input = { schema: 1 as const, made: 'model' as const, format: 'v3' as const, script: { segments: DRAFT_UPDATE.segments.map(({ text }) => text) } };
    const kept = await store.addVersion(id, { mode: 'animated', input, costUsd: null, seconds: 1, answer: JSON.stringify(DRAFT_UPDATE.answer), project });
    expect(kept.kind).toBe('ok');
    const version = (await mcp.call('get_version', { storyboardId: id })).data as { holds: string; blocks: { id: string }[] };
    expect(version.holds).toBe('animated draft');
    const answer = await call('add_notes', {
      versionId: 'v2',
      notes: [
        { scope: 'frame', target: 'p3', text: 'Slower' },
        { scope: 'block', target: version.blocks[0]!.id, text: 'Rounder' },
      ],
    });
    expect(answer.data).toMatchObject({ versionId: 'v2', notes: { total: 2 } });
  });

  it('finds the variant of the version by its id alone, and the link names it', async () => {
    await store.createEdition(id, { name: 'Short', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' });
    const { mode, input } = (await read('e1')).versions[0]!;
    const { project } = (await store.readVersion(id, 'v1'))!;
    await store.addVersion(id, { mode, input, costUsd: null, seconds: 1, answer: PARCEL_ANSWER, project }, new Date(), undefined, 'e2');
    const answer = await call('add_notes', { versionId: 'v2', notes: [{ scope: 'story', text: 'Shorter' }] });
    expect(answer.data.link).toBe(`${ORIGIN}/create?id=${id}&edition=e2&${link}`);
    expect((await read('e2')).notes).toHaveLength(1);
    expect((await read('e1')).notes).toHaveLength(0);
  });

  it('keeps a change that was saved after the version was read', async () => {
    const actual = await vi.importActual<typeof import('@/lib/server/storyboards')>('@/lib/server/storyboards');
    vi.mocked(store.readVersion).mockImplementationOnce(async (storyboard, version) => {
      const found = await actual.readVersion(storyboard, version);
      await actual.editStoryboard(storyboard, ({ scenes }) => ({ scenes: scenes.map((scene, index) => (index === 0 ? { ...scene, title: 'Changed' } : scene)) }));
      return found;
    });
    await call('add_notes', { notes: [{ scope: 'story', text: 'Warmer' }] });
    const doc = await read();
    expect(doc.scenes[0]?.title).toBe('Changed');
    expect(doc.notes).toHaveLength(1);
  });

  it('names the field of a wrong note', async () => {
    const wrong = async (note: Record<string, unknown>) => (await call('add_notes', { notes: [note] })).text;
    expect(await wrong({ scope: 'story', text: '  ' })).toContain('text');
    expect(await wrong({ scope: 'story', text: 'x'.repeat(2001) })).toContain('text');
    expect(await wrong({ scope: 'key-visual', target: 'parcel', text: 'x' })).toContain('scope');
    expect((await read()).notes).toHaveLength(0);
  });
});

describe('delete_notes', () => {
  it('deletes notes, or none when one id is wrong', async () => {
    const { added } = (await call('add_notes', { notes: [{ scope: 'story', text: 'a' }, { scope: 'story', text: 'b' }] })).data as { added: string[] };
    expect(await call('delete_notes', { noteIds: [added[0], 'n-none'] })).toMatchObject({ isError: true, text: 'Version v1 has no note n-none.' });
    expect((await read()).notes).toHaveLength(2);
    expect((await call('delete_notes', { noteIds: [added[0]] })).data).toMatchObject({ versionId: 'v1', notes: { total: 1 } });
    expect((await call('delete_notes', { noteIds: [added[1]] })).data).not.toHaveProperty('notes');
    expect((await read()).notes).toHaveLength(0);
  });
});

describe('approve_frames', () => {
  it('approves in story order and takes back', async () => {
    const answer = await call('approve_frames', { frameIds: ['p2', 'p1'] });
    expect(answer.data).toMatchObject({ approved: [{ id: 'p1', place: '1.1' }, { id: 'p2', place: '1.2' }], link: `${ORIGIN}/create?id=${id}&${link}` });
    expect(answer.data.frames).toBeGreaterThanOrEqual(2);
    expect((await read()).approvals).toHaveLength(2);
    expect((await call('approve_frames', { frameIds: ['p1'], approved: false })).data.approved).toEqual([{ id: 'p2', place: '1.2' }]);
    expect((await read()).approvals.map(({ frameId }) => frameId)).toEqual(['p2']);
  });

  it('refuses a frame with a note', async () => {
    await call('add_notes', { notes: [{ scope: 'frame', target: 'p1', text: 'x' }] });
    expect(await call('approve_frames', { frameIds: ['p1'] })).toMatchObject({ isError: true, text: 'Key frame p1 has a note of its own. Delete the note first.' });
    expect((await read()).approvals).toHaveLength(0);
  });
});

describe('restore_version', () => {
  it('makes an earlier version current, and saves nothing for the current one', async () => {
    await keepParcel(id);
    const { updatedAt } = await read();
    expect((await call('restore_version', { versionId: 'v2' })).data).toMatchObject({ currentVersionId: 'v2' });
    expect((await read()).updatedAt).toBe(updatedAt);
    const answer = await call('restore_version');
    expect(answer.data).toMatchObject({ storyboardId: id, currentVersionId: 'v1', made: 'Storyboard', link: `${ORIGIN}/create?id=${id}&${link}` });
    expect((await read()).currentVersionId).toBe('v1');
    expect(await call('restore_version', { versionId: 'v9' })).toMatchObject({ isError: true, text: 'No such version.' });
    expect(await call('restore_version', { storyboardId: 'none-abcdef' })).toMatchObject({ isError: true, text: 'No such storyboard.' });
  });
});

it('says that "leave it as it is" approves nothing', async () => {
  const { tools } = await mcp.client.listTools();
  expect(tools.find(({ name }) => name === 'approve_frames')?.description).toContain('"leave it as it is" is no approval');
});

it('marks only delete_notes as destructive', async () => {
  const { tools } = await mcp.client.listTools();
  const hints = Object.fromEntries(tools.map(({ name, annotations }) => [name, annotations?.destructiveHint]));
  expect(hints).toMatchObject({ add_notes: false, delete_notes: true, approve_frames: false, restore_version: false });
});
