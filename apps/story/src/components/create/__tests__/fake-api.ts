import { vi } from 'vitest';
import { newStoryboard, type StoryboardDoc } from '@/lib/storyboard-doc';

/** A fake `fetch` for component tests: routes keyed '<METHOD> <path>' (no query); unknown ones answer 404 `{ error }`. */

export type FakeRoute = (init: RequestInit | undefined, url: string) => Response | Promise<Response>;

export interface FakeCall {
  method: string;
  path: string;
  url: string;
  init: RequestInit | undefined;
  body: unknown;
}

export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export function fakeApi(routes: Record<string, FakeRoute>): { calls: FakeCall[]; fetch: ReturnType<typeof vi.fn> } {
  const calls: FakeCall[] = [];
  const fetchFake = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const path = url.split('?')[0] ?? url;
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: unknown = undefined;
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    calls.push({ method, path, url, init, body });
    const route = routes[`${method} ${path}`];
    return route ? route(init, url) : jsonResponse({ error: 'Not found.' }, 404);
  });
  vi.stubGlobal('fetch', fetchFake);
  return { calls, fetch: fetchFake };
}

export const DOC_ID = 'q3-review-1a2b3c';

/** A valid stored storyboard with one version, current 'v1'. */
export function storedDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  const base = newStoryboard(DOC_ID, 'Q3 review', new Date('2026-12-01T10:00:00.000Z'));
  return {
    ...base,
    versions: [
      {
        id: 'v1',
        createdAt: '2026-12-01T11:00:00.000Z',
        mode: 'storyboard',
        input: { schema: 1, made: 'model', format: 'v3', script: { segments: ['One.'] } },
        answerFile: 'v1.answer.json',
        projectFile: null,
        promptFile: null,
        costUsd: null,
        seconds: 1,
      },
    ],
    currentVersionId: 'v1',
    ...over,
  };
}
