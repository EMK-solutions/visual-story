import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { frameAreasDir, handStoryDir, readFrameAreaAnswer } from '@/lib/server/frame-areas';
import { GET } from '../route';

vi.mock('@/lib/server/frame-areas', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/server/frame-areas')>();
  return { ...original, readFrameAreaAnswer: vi.fn(original.readFrameAreaAnswer) };
});

const get = (query: string) => GET(new NextRequest(`http://localhost/api/frame-areas${query}`));

describe('GET /api/frame-areas', () => {
  it('answers the hand-written answer of a Frame areas story', async () => {
    const response = await get('?id=fa-agenda');
    expect(response.status).toBe(200);
    const file: unknown = JSON.parse(await readFile(path.join(frameAreasDir(), 'fa-agenda.answer.json'), 'utf8'));
    expect(await response.json()).toEqual({ answer: file });
  });

  it('answers the hand-written answer of a story with a speaker', async () => {
    const response = await get('?id=speaker-split-corner');
    expect(response.status).toBe(200);
    const file: unknown = JSON.parse(await readFile(path.join(handStoryDir('speaker-split-corner'), 'speaker-split-corner.answer.json'), 'utf8'));
    expect(await response.json()).toEqual({ answer: file });
  });

  it.each(['?id=speaker-nope', '?id=fa-nope', '', '?id=../fa-agenda'])('answers 404 for %j', async (query) => {
    const response = await get(query);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'No such frame-area story' });
  });

  it('answers 500 without details when the answer cannot be read', async () => {
    vi.mocked(readFrameAreaAnswer).mockRejectedValueOnce(new Error('ENOENT: C:/secret/path'));
    const response = await get('?id=fa-agenda');
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'The answer could not be read.' });
  });
});
