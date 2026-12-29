import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import * as store from '@/lib/server/storyboards';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

vi.mock('@/lib/server/storyboards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/storyboards')>();
  return { ...actual, listStoryboards: vi.fn(actual.listStoryboards) };
});

const ORIGIN = 'http://localhost:3001';
const LONG_ANSWER_LIMIT = 10_000;

useTempStudio();

let mcp: McpTestClient;
beforeEach(async () => {
  mcp = await connectMcp();
});
afterEach(() => mcp.close());

const make = async (name: string, scenes: StoryboardScene[] = [], day = 1) => (await store.createStoryboard(name, new Date(Date.UTC(2026, 11, day)), undefined, { scenes })).id;
const scene = (number: number, over: Partial<StoryboardScene> = {}): StoryboardScene => ({ id: `scene-${number}`, title: `Scene ${number}`, shows: 'A chart', speech: 'Sales went up.', ...over });
const addParcelVersion = async (id: string) => {
  const { mode, input, costUsd, seconds, scenes } = PARCEL_V1;
  await store.addVersion(id, { mode, input, costUsd, seconds, scenes, answer: PARCEL_ANSWER, project: PARCEL_PROJECT });
};
const get = (storyboardId: string, more: Record<string, unknown> = {}) => mcp.call('get_storyboard', { storyboardId, ...more });

describe('list_storyboards', () => {
  it('is empty at first', async () => {
    expect((await mcp.call('list_storyboards')).data).toEqual({ total: 0, storyboards: [] });
  });

  it('lists the newest change first, with the names of several variants', async () => {
    const old = await make('Old', [scene(1)], 1);
    const recent = await make('Recent', [], 2);
    await store.createEdition(old, { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' }, new Date(Date.UTC(2026, 11, 3)));
    const { data } = await mcp.call('list_storyboards');
    expect(data).toEqual({
      total: 2,
      storyboards: [
        { id: old, name: 'Old', updatedAt: '2026-12-03T00:00:00.000Z', scenes: 1, versions: 0, variants: ['Original', 'Vertical'] },
        { id: recent, name: 'Recent', updatedAt: '2026-12-02T00:00:00.000Z', scenes: 0, versions: 0 },
      ],
    });
  });

  it('stops at 100 and says how many there are', async () => {
    const summaries = Array.from({ length: 101 }, (_, index) => ({ id: `s-${index}`, name: 'S', updatedAt: '2026-12-01T00:00:00.000Z', scenes: 0, versions: 0, editions: ['Original'] }));
    vi.mocked(store.listStoryboards).mockResolvedValueOnce(summaries);
    const { data } = await mcp.call('list_storyboards');
    expect(data.total).toBe(101);
    expect(data.storyboards).toHaveLength(100);
  });
});

describe('get_storyboard', () => {
  it('gives the brief and the scenes with their texts', async () => {
    const staged = scene(2, { staging: { kind: 'beside', side: 'left', share: 70 }, speech: '# Not spoken\nSales went up.' });
    const id = await make('Sales', [scene(1), staged]);
    const { data } = await get(id);
    expect(data).toMatchObject({ storyboardId: id, brief: { name: 'Sales', colours: 'midnight', format: { shape: '16:9' } }, versions: { total: 0, newest: [] }, currentVersionId: null });
    expect(data).not.toHaveProperty('variants');
    expect(data).not.toHaveProperty('nextScene');
    const [first, second] = data.scenes as Record<string, unknown>[];
    expect(first).toEqual({ id: 'scene-1', position: 1, title: 'Scene 1', shows: 'A chart', speech: 'Sales went up.', state: 'no key frames' });
    expect(second).toMatchObject({ layout: { kind: 'beside', side: 'left' }, warnings: expect.arrayContaining([expect.stringContaining('# Not spoken')]) });
    expect(second?.layout).not.toHaveProperty('share');
  });

  it('links to the public address behind a proxy', async () => {
    const id = await make('Behind a proxy');
    const outside = await connectMcp({ 'x-forwarded-host': 'app.animastory.app', 'x-forwarded-proto': 'https' });
    const { data } = await outside.call('get_storyboard', { storyboardId: id });
    await outside.close();
    expect(data.link).toBe(`https://app.animastory.app/create?id=${id}&step=1`);
  });

  it('links to the brief, the script or Review', async () => {
    const empty = await make('Empty');
    const written = await make('Written', PARCEL_SCENES);
    expect((await get(empty)).data.link).toBe(`${ORIGIN}/create?id=${empty}&step=1`);
    expect((await get(written)).data.link).toBe(`${ORIGIN}/create?id=${written}&step=2`);
    await addParcelVersion(written);
    const { data } = await get(written);
    expect(data.link).toBe(`${ORIGIN}/create?id=${written}&step=4`);
    expect(data.versions).toMatchObject({ total: 1, newest: [{ id: 'v1', made: 'Storyboard' }] });
    expect(data.currentVersionId).toBe('v1');
  });

  it('says what changed since the key frames were made', async () => {
    const id = await make('Parcel', PARCEL_SCENES);
    await addParcelVersion(id);
    await store.editStoryboard(id, (doc) => ({ scenes: doc.scenes.map((one, index) => (index === 0 ? { ...one, speech: `${one.speech} And more.` } : one)) }));
    const [first] = (await get(id)).data.scenes as Record<string, unknown>[];
    expect(first).toMatchObject({ state: 'script changed', changed: ['words'] });
  });

  it('stays short for ten scenes of 500 characters', async () => {
    const id = await make('Ten', Array.from({ length: 10 }, (_, index) => scene(index + 1, { speech: 'word '.repeat(100) })));
    expect((await get(id)).text.length).toBeLessThan(LONG_ANSWER_LIMIT);
  });

  it('gives a long script in parts', async () => {
    const id = await make('Long', [1, 2, 3].map((number) => scene(number, { speech: 'word '.repeat(4000) })));
    expect((await get(id)).data.nextScene).toBe(2);
    const { data } = await get(id, { fromScene: 3 });
    expect(data.scenes).toMatchObject([{ id: 'scene-3', position: 3 }]);
    expect(data).not.toHaveProperty('nextScene');
  });

  it('refuses a position past the end', async () => {
    const id = await make('Two', [scene(1), scene(2)]);
    const empty = await make('None');
    expect((await get(id, { fromScene: 3 })).text).toBe('The script has 2 scenes.');
    expect((await get(empty, { fromScene: 1 })).isError).toBe(false);
    expect((await get(empty, { fromScene: 2 })).text).toBe('The script has 0 scenes.');
  });

  it('names a malformed id and an unknown one', async () => {
    const malformed = await get('../secret');
    expect(malformed.isError).toBe(true);
    expect(malformed.text).toContain('storyboardId: Not a storyboard id.');
    expect((await get('no-such-1a2b3c')).text).toBe('No such storyboard.');
  });

  it('needs the variant when there are several', async () => {
    const id = await make('Sales', [scene(1)]);
    await store.createEdition(id, { name: 'Vertical', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    await store.changeEdition(id, 'e2', { isArchived: true });
    expect((await get(id)).text).toBe('This storyboard has several variants. Give editionId: e1 "Original" (16:9), e2 "Vertical" (9:16, archived).');
    const { data } = await get(id, { editionId: 'e2' });
    expect(data).toMatchObject({
      brief: { format: { shape: '9:16' } },
      link: `${ORIGIN}/create?id=${id}&edition=e2&step=2`,
      variants: [
        { id: 'e1', name: 'Original', shape: '16:9', isArchived: false },
        { id: 'e2', name: 'Vertical', shape: '9:16', isArchived: true, isOpen: true },
      ],
    });
    expect((await get(id, { editionId: 'e9' })).text).toBe('No such variant.');
  });

  it('does not show a path for a damaged storyboard', async () => {
    const id = await make('Broken');
    writeFileSync(path.join(process.cwd(), 'storyboards', id, 'storyboard.json'), 'broken');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer = await get(id);
    expect([answer.isError, answer.text]).toEqual([true, 'The storyboard could not be read.']);
  });
});
