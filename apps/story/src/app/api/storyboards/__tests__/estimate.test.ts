import { NextRequest } from 'next/server';
import { KEY_FRAMES_FIXTURES } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newStoryboard, type StoryboardDoc } from '@/lib/storyboard-doc';
import { scenesEstimateSchema } from '@/lib/storyboard-estimate';
import { GET } from '../[id]/estimate/route';

const mocks = vi.hoisted(() => ({ guideFails: false, createChat: vi.fn() }));
const store = vi.hoisted(() => ({ readStoryboard: vi.fn(), readAllVersions: vi.fn(), readVersion: vi.fn() }));
vi.mock('@/lib/server/storyboards', () => ({
  ...store,
  readEdition: async (...asked: unknown[]) => {
    const doc: unknown = await store.readStoryboard(...asked);
    return doc ? { doc, editionId: 'e1', editions: [] } : null;
  },
}));
vi.mock('@/lib/server/key-frames-guide', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/key-frames-guide')>();
  return {
    ...actual,
    loadKeyFramesGuide: (...args: Parameters<typeof actual.loadKeyFramesGuide>) =>
      mocks.guideFails ? Promise.reject(new Error('ENOENT: C:/secret/path/key-frames.md')) : actual.loadKeyFramesGuide(...args),
  };
});
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));

const ID = 'parcel-1a2b3c';
const texts = KEY_FRAMES_FIXTURES.parcel.segments.map((segment) => segment.text);
const docWith = (speech: string): StoryboardDoc => ({
  ...newStoryboard(ID, 'Parcel', new Date('2026-12-19T10:00:00.000Z')),
  scenes: speech === '' ? [] : [{ id: 'scene-aaaa1111', title: 'One', shows: '', speech }],
});
const get = async (id = ID, query = '') => {
  const response = await GET(new NextRequest(`http://localhost/api/storyboards/${id}/estimate${query}`), { params: Promise.resolve({ id }) });
  return { status: response.status, data: (await response.json()) as Record<string, unknown> };
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  mocks.guideFails = false;
  mocks.createChat.mockReset().mockImplementation(() => {
    throw new Error('no model call in an estimate');
  });
  store.readStoryboard.mockReset();
  store.readVersion.mockReset();
  store.readAllVersions.mockReset().mockResolvedValue([]);
});
afterEach(() => vi.unstubAllEnvs());

describe('GET /api/storyboards/[id]/estimate', () => {
  it('answers both estimates', async () => {
    store.readStoryboard.mockResolvedValue(docWith(texts.join(' ')));
    const { status, data } = await get();
    expect(status).toBe(200);
    expect(data.problem).toBeNull();
    expect(Object.keys(data.estimates as object).sort()).toEqual(['animated', 'key-frames']);
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('answers a problem with 200', async () => {
    store.readStoryboard.mockResolvedValue(docWith(''));
    expect(await get()).toEqual({ status: 200, data: { problem: 'The storyboard has no words yet.', segments: 0, estimates: null } });
  });

  it('answers for chosen scenes of a first run', async () => {
    store.readStoryboard.mockResolvedValue(docWith(texts.join(' ')));
    const { status, data } = await get(ID, '?scenes=scene-aaaa1111');
    expect(status).toBe(200);
    expect(scenesEstimateSchema.parse(data)).toMatchObject({ problem: null, segments: 4, estimate: { mode: 'key-frames' } });
    expect(store.readVersion).not.toHaveBeenCalled();
    expect(mocks.createChat).not.toHaveBeenCalled();
  });

  it('answers 404 for a base that is not there, and a refusal of the run as a problem', async () => {
    store.readStoryboard.mockResolvedValue(docWith(texts.join(' ')));
    store.readVersion.mockResolvedValue(null);
    expect(await get(ID, '?scenes=scene-aaaa1111&base=v7')).toEqual({ status: 404, data: { error: 'No such version.' } });
    // Not asked for: it is no version of the variant.
    expect(store.readVersion).not.toHaveBeenCalled();
    expect(await get(ID, '?scenes=scene-gone')).toEqual({ status: 200, data: { problem: 'One of the scenes is not in the script any more. Reload the page.', segments: 0, estimate: null } });
  });

  it.each(['?scenes=', '?scenes=scene-a,', '?scenes=../x', '?scenes=scene-a,scene-a', '?base=v1', '?scenes=scene-a&base=', '?scenes=scene-a&base=1'])('refuses %s', async (query) => {
    expect(await get(ID, query)).toEqual({ status: 400, data: { error: 'Not a list of scenes and a version.' } });
    expect(store.readStoryboard).not.toHaveBeenCalled();
  });

  it('refuses an id that is not one', async () => {
    expect(await get('Q3')).toEqual({ status: 400, data: { error: 'Not a storyboard id.' } });
  });

  it('answers 404 for a storyboard that is not there', async () => {
    store.readStoryboard.mockResolvedValue(null);
    expect(await get()).toEqual({ status: 404, data: { error: 'No such storyboard.' } });
  });

  it('answers 500 without details when the store throws', async () => {
    store.readStoryboard.mockRejectedValue(new Error('EPERM: C:/secret'));
    expect(await get()).toEqual({ status: 500, data: { error: 'The storyboard could not be read.' } });
  });

  it('answers 500 without details when the guide fails', async () => {
    store.readStoryboard.mockResolvedValue(docWith(texts.join(' ')));
    mocks.guideFails = true;
    expect(await get()).toEqual({ status: 500, data: { error: 'The guide could not be loaded.' } });
  });

  it('needs an account outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await get()).status).toBe(401);
    expect(store.readStoryboard).not.toHaveBeenCalled();
  });
});
