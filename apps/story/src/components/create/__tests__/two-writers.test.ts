// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET, PUT } from '@/app/api/storyboards/[id]/route';
import { keepParcel, makeParcelStory, PARCEL_ANSWER } from '@/lib/server/mcp/__tests__/parcel-story';
import { useTempStudio } from '@/lib/server/mcp/__tests__/mcp-client';
import { STUDIO_TOOLS } from '@/lib/server/mcp/server';
import { runStudioTool } from '@/lib/server/mcp/tool';
import { readStoryboard } from '@/lib/server/storyboards';
import type { StoryboardDoc, StoryboardEdit } from '@/lib/storyboard-doc';
import { useStoryboard } from '../use-storyboard';

/** An open page and the tools of a harness on one storyboard: the real hook, routes, tools and files, in both orders of writing. */

const ORIGIN = 'http://localhost:3001';
/** A save builds and writes files; this is far more than it takes. */
const WAIT_MS = 4_000;

// Registered first, so that the pages are closed (below) before the folder is removed.
useTempStudio();

/** Every request a page has sent, with the status of its answer. */
let requests: { method: string; status: number }[] = [];
let pending: Promise<unknown>[] = [];

/** The `fetch` of the page: the routes of the app, without a network. */
function routeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const request = new NextRequest(new URL(url, ORIGIN), { method: init.method, body: init.body, headers: init.headers });
  const context = { params: Promise.resolve({ id: new URL(request.url).pathname.split('/')[3] ?? '' }) };
  const answer = (request.method === 'PUT' ? PUT : GET)(request, context).then((response) => {
    requests.push({ method: request.method, status: response.status });
    return response;
  });
  pending.push(answer);
  return answer;
}

afterEach(async () => {
  cleanup();
  await Promise.all(pending);
  vi.unstubAllGlobals();
  vi.useRealTimers();
  requests = [];
  pending = [];
});

/** Lets file work and answers through, without the clock: the timers of the page are faked. */
async function until(isDone: () => boolean): Promise<void> {
  const end = Date.now() + WAIT_MS;
  let done = false;
  while (!done) {
    if (Date.now() > end) throw new Error('It did not happen.');
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
      done = isDone();
    });
  }
}

type Page = { current: ReturnType<typeof useStoryboard> };

/** A storyboard of two scenes, and pages that have it open. No autosave delay or interval runs by itself: a test sends. */
async function openStory({ pages = 1, withVersion = false } = {}): Promise<{ id: string; open: Page[] }> {
  const { id } = await makeParcelStory();
  if (withVersion) await keepParcel(id);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.stubGlobal('fetch', routeFetch);
  const open = Array.from({ length: pages }, () => renderHook(() => useStoryboard(id)).result);
  await until(() => open.every((page) => page.current.doc !== null));
  return { id, open };
}

async function stored(id: string): Promise<StoryboardDoc> {
  const doc = await readStoryboard(id);
  if (doc === null) throw new Error('No storyboard.');
  return doc;
}

async function tool(name: string, args: Record<string, unknown>): Promise<string> {
  const found = STUDIO_TOOLS.find((each) => each.name === name);
  if (found === undefined) throw new Error(`No tool ${name}.`);
  const { content, isError } = await runStudioTool(found, args, { origin: ORIGIN });
  const text = content[0]?.type === 'text' ? content[0].text : '';
  expect(isError ?? false, text).toBe(false);
  return text;
}

const change = (page: Page, update: (edit: StoryboardEdit) => StoryboardEdit): void => act(() => page.current.change(update));

const type = (page: Page, sceneId: string, speech: string): void =>
  change(page, (edit) => ({ ...edit, scenes: edit.scenes.map((scene) => (scene.id === sceneId ? { ...scene, speech } : scene)) }));

/** Sends what waits, without the delay of the autosave. */
const send = (page: Page): Promise<void> => act(() => page.current.flush());

/** The window gets the focus, so every page looks; then waits until what it should bring is there. */
async function look(isThere: () => boolean): Promise<void> {
  act(() => void window.dispatchEvent(new Event('focus')));
  await until(isThere);
}

const speechOf = (doc: StoryboardDoc | null) => doc?.scenes.map(({ speech }) => speech);
const putStatuses = () => requests.filter(({ method }) => method === 'PUT').map(({ status }) => status);

describe('a studio page and a harness on one storyboard', () => {
  it('keeps both when the page saves first, and shows the change of the tool at the next look', async () => {
    const { id, open } = await openStory();
    const page = open[0]!;
    type(page, 'scene-1', 'Typed.');
    await send(page);
    await tool('update_scene', { storyboardId: id, sceneId: 'scene-2', speech: 'From the harness.' });
    expect(speechOf(await stored(id))).toEqual(['Typed.', 'From the harness.']);
    await look(() => page.current.doc?.scenes[1]?.speech === 'From the harness.');
    expect(speechOf(page.current.doc)).toEqual(['Typed.', 'From the harness.']);
    expect(page.current.save).toEqual({ kind: 'saved' });
  });

  it('keeps both when the tool writes first and the page has not looked', async () => {
    const { id, open } = await openStory();
    const page = open[0]!;
    await tool('update_scene', { storyboardId: id, sceneId: 'scene-2', speech: 'From the harness.' });
    type(page, 'scene-1', 'Typed.');
    await send(page);
    expect(putStatuses()).toEqual([200]);
    expect(speechOf(await stored(id))).toEqual(['Typed.', 'From the harness.']);
    expect(speechOf(page.current.doc)).toEqual(['Typed.', 'From the harness.']);
  });

  it('refuses the same scene, keeps the words of both, and takes the ones of the tool on Reload', async () => {
    const { id, open } = await openStory();
    const page = open[0]!;
    await tool('update_scene', { storyboardId: id, sceneId: 'scene-1', speech: 'From the harness.' });
    type(page, 'scene-1', 'Typed.');
    await send(page);
    expect(putStatuses()).toEqual([409]);
    expect(page.current.conflict).toEqual(['scene:scene-1']);
    expect((await stored(id)).scenes[0]?.speech).toBe('From the harness.');
    expect(page.current.doc?.scenes[0]?.speech).toBe('Typed.');

    await act(async () => expect(await page.current.takeOver()).toBeNull());
    await send(page);
    expect(page.current.conflict).toBeNull();
    expect(page.current.save).toEqual({ kind: 'saved' });
    expect((await stored(id)).scenes[0]?.speech).toBe('From the harness.');
    expect(page.current.doc?.scenes[0]?.speech).toBe('From the harness.');
  });

  it('keeps the scene of the tool and the scene of the page when both add one', async () => {
    const { id, open } = await openStory();
    const page = open[0]!;
    await tool('add_scenes', { storyboardId: id, scenes: [{ title: 'From the harness' }] });
    change(page, (edit) => ({ ...edit, scenes: [...edit.scenes, { id: 'scene-typed', title: 'From the page', shows: '', speech: '' }] }));
    await send(page);
    expect(putStatuses()).toEqual([200]);
    const titles = (await stored(id)).scenes.map(({ title }) => title);
    expect(titles).toHaveLength(4);
    expect(titles).toEqual(expect.arrayContaining(['From the harness', 'From the page']));
    expect(page.current.doc?.scenes.map(({ title }) => title)).toEqual(titles);
  });

  it('keeps the note of the tool and the approval of the page', async () => {
    const { id, open } = await openStory({ withVersion: true });
    const page = open[0]!;
    await tool('add_notes', { storyboardId: id, versionId: 'v1', notes: [{ scope: 'frame', target: 'p2', text: 'Larger parcel' }] });
    change(page, (edit) => ({ ...edit, approvals: [...edit.approvals, { versionId: 'v1', frameId: 'p1', at: new Date().toISOString() }] }));
    await send(page);
    expect(putStatuses()).toEqual([200]);
    const doc = await stored(id);
    expect(doc.notes.map(({ target }) => target)).toEqual(['p2']);
    expect(doc.approvals.map(({ frameId }) => frameId)).toEqual(['p1']);
    expect(page.current.doc?.notes).toEqual(doc.notes);
  });

  it('saves an unsaved word after the harness kept a version, and the version stays the current one', async () => {
    const { id, open } = await openStory();
    const page = open[0]!;
    type(page, 'scene-1', 'Typed.');
    const run = { storyboardId: id, mode: 'key-frames' };
    await tool('get_own_model_request', run);
    const reply = JSON.parse(await tool('submit_own_model_answer', { ...run, answer: PARCEL_ANSWER, model: 'Test model' })) as { state: string };
    expect(reply.state).toBe('done');
    expect(page.current.save).toEqual({ kind: 'waiting' });
    await send(page);
    expect(putStatuses()).toEqual([200]);
    const doc = await stored(id);
    expect(doc.scenes[0]?.speech).toBe('Typed.');
    expect(doc.versions.map((version) => version.id)).toEqual(['v1']);
    expect(doc.currentVersionId).toBe('v1');
    expect(page.current.doc?.currentVersionId).toBe('v1');
  });

  it('keeps both when the page is left with a change that waits', async () => {
    const { id, open } = await openStory();
    const page = open[0]!;
    await tool('update_scene', { storyboardId: id, sceneId: 'scene-2', speech: 'From the harness.' });
    type(page, 'scene-1', 'Typed.');
    act(() => void window.dispatchEvent(new Event('pagehide')));
    // Not by reading the file in a loop: a rename over an open file is tried again after a timer, which is faked.
    await until(() => putStatuses().length === 1);
    expect(putStatuses()).toEqual([200]);
    expect(speechOf(await stored(id))).toEqual(['Typed.', 'From the harness.']);
  });

  it('refuses neither of two pages that change different scenes', async () => {
    const { id, open } = await openStory({ pages: 2 });
    const [first, second] = [open[0]!, open[1]!];
    type(first, 'scene-1', 'First page.');
    type(second, 'scene-2', 'Second page.');
    await send(first);
    await send(second);
    expect(putStatuses()).toEqual([200, 200]);
    expect(speechOf(await stored(id))).toEqual(['First page.', 'Second page.']);
  });

  it('takes the save of a page from before the change, which writes over the tool', async () => {
    const { id } = await openStory({ pages: 0 });
    const { name, settings, scenes, notes, approvals } = await stored(id);
    await tool('update_scene', { storyboardId: id, sceneId: 'scene-2', speech: 'From the harness.' });
    const body = JSON.stringify({ name, settings, notes, approvals, scenes: scenes.map((scene, index) => (index === 0 ? { ...scene, speech: 'Typed.' } : scene)) });
    const response = await routeFetch(`/api/storyboards/${id}`, { method: 'PUT', body });
    expect(response.status).toBe(200);
    // Without `base` the whole copy of the page is saved: the change of the tool is gone. Such a page is reloaded once.
    expect(speechOf(await stored(id))).toEqual(['Typed.', scenes[1]?.speech]);
  });
});
