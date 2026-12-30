import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PARCEL_ANSWER, PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import * as store from '@/lib/server/storyboards';
import { MAX_VERSIONS } from '@/lib/storyboard-doc';
import { runTarget, type RunAsk } from '../run-target';
import { ToolError } from '../tool';
import { useTempStudio } from './mcp-client';
import { makeParcelStory } from './parcel-story';

vi.mock('@/lib/server/storyboards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/storyboards')>();
  return { ...actual, openEdition: vi.fn(actual.openEdition) };
});

useTempStudio();

let id = '';
beforeEach(async () => {
  id = (await makeParcelStory()).id;
});

async function keep(kind: 'key frames' | 'draft', editionId?: string): Promise<void> {
  const { mode, input, costUsd, seconds } = PARCEL_V1;
  const made = kind === 'draft' ? { mode: 'animated' as const, input: { ...input, format: 'v3' as const } } : { mode, input };
  const kept = await store.addVersion(id, { ...made, costUsd, seconds, answer: PARCEL_ANSWER, project: null }, new Date(), undefined, editionId);
  expect(kept.kind).toBe('ok');
}
const requestOf = async (ask: Partial<RunAsk> = {}) => (await runTarget({ storyboardId: id, mode: 'key-frames', ...ask })).request;
const refusal = (ask: Partial<RunAsk>): Promise<string | null> =>
  requestOf(ask).then(
    () => null,
    (error: unknown) => (error instanceof ToolError ? error.message : `not a ToolError: ${String(error)}`),
  );
const ONE = { sceneIds: ['scene-1'] };

describe('a run of the whole script', () => {
  it('names the variant and no base', async () => {
    await keep('key frames');
    expect(await requestOf()).toEqual({ mode: 'key-frames', storyboardId: id, editionId: 'e1' });
    expect(await requestOf({ mode: 'animated', baseVersionId: null })).toEqual({ mode: 'animated', storyboardId: id, editionId: 'e1' });
  });

  it('takes no base version', async () => {
    await keep('key frames');
    expect(await refusal({ baseVersionId: 'v1' })).toContain('baseVersionId goes with sceneIds.');
  });
});

describe('a run of chosen scenes', () => {
  it('builds on the current version, on the named one, or on none', async () => {
    expect(await requestOf(ONE)).toEqual({ mode: 'key-frames', storyboardId: id, editionId: 'e1', ...ONE, basedOn: null });
    await keep('key frames');
    await keep('key frames');
    expect((await requestOf(ONE)).basedOn).toBe('v2');
    expect((await requestOf({ ...ONE, baseVersionId: 'v1' })).basedOn).toBe('v1');
    expect((await requestOf({ ...ONE, baseVersionId: null })).basedOn).toBeNull();
  });

  it('finds the variant by the base version', async () => {
    await keep('key frames');
    await store.createEdition(id, { name: 'Short', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' });
    await keep('key frames', 'e2');
    expect(await requestOf({ ...ONE, baseVersionId: 'v2' })).toMatchObject({ editionId: 'e2', basedOn: 'v2' });
    expect(await refusal({ ...ONE, editionId: 'e1', baseVersionId: 'v2' })).toBe('No such version.');
    expect(await refusal(ONE)).toContain('Give editionId: e1 "Original"');
  });

  it('refuses an animated draft without a draft to build on', async () => {
    const needed = 'An animated draft of chosen scenes needs an animated draft as its base, and';
    expect(await refusal({ ...ONE, mode: 'animated' })).toBe(`${needed} there is none yet.`);
    await keep('key frames');
    expect(await refusal({ ...ONE, mode: 'animated' })).toBe(`${needed} v1 holds key frames.`);
  });

  it('refuses key frames on a draft, and takes a draft for a draft', async () => {
    await keep('key frames');
    await keep('draft');
    expect(await refusal(ONE)).toBe('Version v2 is an animated draft: use mode animated, or give the baseVersionId of a version with key frames.');
    expect((await requestOf({ ...ONE, baseVersionId: 'v1' })).basedOn).toBe('v1');
    expect((await requestOf({ ...ONE, mode: 'animated' })).basedOn).toBe('v2');
  });
});

describe('an update', () => {
  const UPDATE = { mode: 'update' } as const;

  it('starts from the current version or the named one, and has no scenes', async () => {
    await keep('key frames');
    await keep('key frames');
    expect(await requestOf(UPDATE)).toEqual({ mode: 'update', storyboardId: id, editionId: 'e1', basedOn: 'v2' });
    expect((await requestOf({ ...UPDATE, baseVersionId: 'v1' })).basedOn).toBe('v1');
  });

  it('takes a draft too', async () => {
    await keep('draft');
    expect((await requestOf(UPDATE)).basedOn).toBe('v1');
  });

  it('finds the variant by the version', async () => {
    await keep('key frames');
    await store.createEdition(id, { name: 'Short', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' });
    await keep('key frames', 'e2');
    expect(await requestOf({ ...UPDATE, baseVersionId: 'v2' })).toMatchObject({ editionId: 'e2', basedOn: 'v2' });
  });

  it('needs a version, and takes no scenes', async () => {
    expect(await refusal(UPDATE)).toBe('The storyboard has no version to update yet. Make key frames first.');
    await keep('key frames');
    expect(await refusal({ ...UPDATE, ...ONE })).toBe('sceneIds does not go with mode update: the notes say what changes.');
  });
});

it('refuses any run when the storyboard can keep no more versions', async () => {
  const view = await store.openEdition(id);
  if (view === null) throw new Error('no storyboard');
  const versions = Array.from({ length: MAX_VERSIONS }, (_, index) => ({ ...PARCEL_V1, id: `v${index + 1}` }));
  const full = { ...view, doc: { ...view.doc, versions } };
  vi.mocked(store.openEdition).mockResolvedValueOnce(full).mockResolvedValueOnce(full).mockResolvedValueOnce(full);
  expect(await refusal({})).toContain(`This storyboard has ${MAX_VERSIONS} versions`);
  expect(await refusal(ONE)).toContain('Start a new storyboard.');
  expect(await refusal({ mode: 'update' })).toContain('Start a new storyboard.');
});
