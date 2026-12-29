import { vi } from 'vitest';
import { RUN_LINES_TYPE, type RunLine } from '@/lib/run-lines';
import type { EditionSummary } from '@/lib/story-editions';
import { lookOf } from '@/lib/story-look';
import { DEFAULT_STORYBOARD_SETTINGS, newStoryboard, type StoryboardDoc, type StoryboardSave } from '@/lib/storyboard-doc';
import { mergeEdits } from '@/lib/storyboard-merge';
import { withLaterMarks } from '@/lib/storyboard-notes';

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

const RUN_HEADERS = { 'content-type': `${RUN_LINES_TYPE}; charset=utf-8` };
const lineText = (line: RunLine): string => `${JSON.stringify(line)}\n`;

/** A run that answered with these lines and ended. */
export const runResponse = (lines: readonly RunLine[], status = 200): Response => new Response(lines.map(lineText).join(''), { status, headers: RUN_HEADERS });

/** A run whose lines the test sends one by one; `end` closes the connection, `lose` breaks it. */
export function openRun(): { response: Response; send: (line: RunLine) => void; end: () => void; lose: () => void } {
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({ start: (started) => void (controller = started) });
  const encoder = new TextEncoder();
  return {
    response: new Response(body, { status: 200, headers: RUN_HEADERS }),
    send: (line) => controller?.enqueue(encoder.encode(lineText(line))),
    end: () => controller?.close(),
    lose: () => controller?.error(new TypeError('network error')),
  };
}

/** The one variant of a storyboard whose test names none. */
export const ORIGINAL: EditionSummary = { id: 'e1', name: 'Original', isArchived: false, shape: '16:9', look: lookOf(DEFAULT_STORYBOARD_SETTINGS), hasOwnLook: false, versions: 1, keyFramesId: 'v1', keyFramesShape: '16:9' };

/** The answer of the read route, with one variant when the test gives a document only. */
async function withEditions(response: Response): Promise<Response> {
  if (!response.ok) return response;
  const body = (await response.json()) as Record<string, unknown>;
  return jsonResponse('doc' in body && !('editions' in body) ? { ...body, editionId: 'e1', editions: [ORIGINAL] } : body, response.status);
}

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
    if (!route) return jsonResponse({ error: 'Not found.' }, 404);
    const response = await route(init, url);
    return method === 'GET' && /^\/api\/storyboards\/[^/]+$/.test(path) ? withEditions(response) : response;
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
        input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: ['One.'] } },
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

/** The document after a PUT, as the store writes it: merged when it says what it started from, else the edit and the marks of versions the page did not know. A conflict throws: a test of one answers the 409 itself. */
export function savedIn(doc: StoryboardDoc, init: RequestInit | undefined): StoryboardDoc {
  const { knownVersionId, hasOwnLook: _own, base, unsure, ...edit } = JSON.parse(String(init?.body)) as StoryboardSave;
  if (base !== undefined) {
    const merged = mergeEdits(base, edit, doc, 'mine', unsure);
    if (merged.conflicts.length > 0) throw new Error(`Both sides changed ${merged.conflicts.join(', ')}`);
    return { ...doc, ...merged.edit };
  }
  return { ...doc, ...edit, ...(knownVersionId === undefined ? {} : withLaterMarks(edit, doc, knownVersionId)) };
}
