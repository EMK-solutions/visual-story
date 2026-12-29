// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardSave, StoryboardScene } from '@/lib/storyboard-doc';
import { mergeEdits } from '@/lib/storyboard-merge';
import { AUTOSAVE_DELAY_MS } from '../autosave';
import { LOOK_EVERY_MS } from '../use-outside-look';
import { useStoryboard } from '../use-storyboard';
import { DOC_ID, ORIGINAL, fakeApi, jsonResponse, savedIn, storedDoc } from './fake-api';

const GET = `GET /api/storyboards/${DOC_ID}`;
const PUT = `PUT /api/storyboards/${DOC_ID}`;
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useStoryboard', () => {
  it('loads the doc', async () => {
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    expect(result.current.doc).toBeNull();
    await settle();
    expect(result.current.doc?.name).toBe('Q3 review');
  });

  it('shows a change at once and PUTs the five fields, the newest version it knows and what it started from, never the current one', async () => {
    const api = fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }), [PUT]: () => jsonResponse({ doc: storedDoc({ name: 'Renamed' }) }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => result.current.change((edit) => ({ ...edit, name: 'Renamed' })));
    expect(result.current.doc?.name).toBe('Renamed');
    expect(result.current.save).toEqual({ kind: 'waiting' });
    await wait(AUTOSAVE_DELAY_MS);
    const put = api.calls.find((call) => call.method === 'PUT');
    expect(Object.keys(put?.body as object).sort()).toEqual(['approvals', 'base', 'knownVersionId', 'name', 'notes', 'scenes', 'settings']);
    expect((put?.body as StoryboardSave).knownVersionId).toBe('v1');
    expect(result.current.save).toEqual({ kind: 'saved' });
  });

  it('takes the server fields of an answer but keeps an edit made during the save', async () => {
    let release: (response: Response) => void = () => undefined;
    const puts: unknown[] = [];
    fakeApi({
      [GET]: () => jsonResponse({ doc: storedDoc() }),
      [PUT]: (init) => {
        puts.push(JSON.parse(String(init?.body)));
        if (puts.length === 1) return new Promise<Response>((resolve) => (release = resolve));
        return jsonResponse({ doc: storedDoc({ name: 'B', updatedAt: '2026-12-02T10:00:00.000Z', currentVersionId: null, versions: [] }) });
      },
    });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => result.current.change((edit) => ({ ...edit, name: 'A' })));
    await wait(AUTOSAVE_DELAY_MS);
    act(() => result.current.change((edit) => ({ ...edit, name: 'B' })));
    release(jsonResponse({ doc: storedDoc({ name: 'A', updatedAt: '2026-12-02T10:00:00.000Z', currentVersionId: null, versions: [] }) }));
    await settle();
    expect(result.current.doc?.name).toBe('B');
    expect(result.current.doc?.updatedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(result.current.doc?.currentVersionId).toBeNull();
    expect((puts[1] as { name: string }).name).toBe('B');
  });

  it('reports a missing storyboard', async () => {
    fakeApi({});
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    expect(result.current.loadError).toBe('missing');
  });

  it('shows the route text of a failed load and loads again on retry', async () => {
    let calls = 0;
    fakeApi({ [GET]: () => (++calls === 1 ? jsonResponse({ error: 'The storyboard could not be read.' }, 500) : jsonResponse({ doc: storedDoc() })) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    expect(result.current.loadError).toBe('The storyboard could not be read.');
    act(() => result.current.retry());
    await settle();
    expect(result.current.loadError).toBeNull();
    expect(result.current.doc?.id).toBe(DOC_ID);
  });

  it('brings the saved values back after a new mount (AC-SB-002-4)', async () => {
    let stored = storedDoc();
    fakeApi({
      [GET]: () => jsonResponse({ doc: stored }),
      [PUT]: (init) => {
        stored = savedIn(stored, init);
        return jsonResponse({ doc: stored });
      },
    });
    const first = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => first.result.current.change((edit) => ({ ...edit, name: 'Kept' })));
    await wait(AUTOSAVE_DELAY_MS);
    first.unmount();
    const second = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    expect(second.result.current.doc?.name).toBe('Kept');
  });

  it('asks before leaving while something is unsaved, and not after', async () => {
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }), [PUT]: () => jsonResponse({ doc: storedDoc() }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => result.current.change((edit) => ({ ...edit, name: 'Edited' })));
    const waiting = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(waiting);
    expect(waiting.defaultPrevented).toBe(true);
    await wait(AUTOSAVE_DELAY_MS);
    const saved = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(saved);
    expect(saved.defaultPrevented).toBe(false);
  });

  it('adopts a server doc with a new version under a name typed before it', async () => {
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => result.current.change((edit) => ({ ...edit, name: 'Typed' })));
    const base = storedDoc();
    const v1 = base.versions[0] as NonNullable<(typeof base.versions)[0]>;
    act(() => result.current.adopt(storedDoc({ versions: [v1, { ...v1, id: 'v2' }], currentVersionId: 'v2' })));
    expect(result.current.doc?.versions.map((version) => version.id)).toEqual(['v1', 'v2']);
    expect(result.current.doc?.currentVersionId).toBe('v2');
    expect(result.current.doc?.name).toBe('Typed');
  });

  it('ignores a server doc older than the local one and takes a newer one', async () => {
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc({ updatedAt: '2026-12-02T10:00:00.000Z' }) }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    const v1 = storedDoc().versions[0] as NonNullable<ReturnType<typeof storedDoc>['versions'][0]>;
    const two = [v1, { ...v1, id: 'v2' }];
    act(() => result.current.adopt(storedDoc({ versions: two, currentVersionId: 'v2', updatedAt: '2026-12-01T10:00:00.000Z' })));
    expect(result.current.doc?.versions.map((version) => version.id)).toEqual(['v1']);
    expect(result.current.doc?.currentVersionId).toBe('v1');
    act(() => result.current.adopt(storedDoc({ versions: two, currentVersionId: 'v2', updatedAt: '2026-12-03T10:00:00.000Z' })));
    expect(result.current.doc?.versions.map((version) => version.id)).toEqual(['v1', 'v2']);
    expect(result.current.doc?.currentVersionId).toBe('v2');
  });

  it('keeps a restored current version when a PUT answer sent before the restore comes late', async () => {
    const v1 = storedDoc().versions[0] as NonNullable<ReturnType<typeof storedDoc>['versions'][0]>;
    const two = [v1, { ...v1, id: 'v2', answerFile: 'v2.answer.json', createdAt: '2026-12-01T12:00:00.000Z' }];
    let release: (response: Response) => void = () => undefined;
    fakeApi({
      [GET]: () => jsonResponse({ doc: storedDoc({ versions: two, currentVersionId: 'v2' }) }),
      [PUT]: () => new Promise<Response>((resolve) => (release = resolve)),
    });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => result.current.change((edit) => ({ ...edit, name: 'Renamed' })));
    await wait(AUTOSAVE_DELAY_MS);
    act(() => result.current.adopt(storedDoc({ versions: two, currentVersionId: 'v1', updatedAt: '2026-12-03T10:00:00.000Z' })));
    release(jsonResponse({ doc: storedDoc({ name: 'Renamed', versions: two, currentVersionId: 'v2', updatedAt: '2026-12-02T10:00:00.000Z' }) }));
    await settle();
    expect(result.current.doc?.currentVersionId).toBe('v1');
    expect(result.current.doc?.name).toBe('Renamed');
  });

  it('knows an edit is not saved until the save is done', async () => {
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }), [PUT]: () => jsonResponse({ doc: storedDoc({ name: 'Renamed' }) }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    expect(result.current.hasUnsaved()).toBe(false);
    act(() => result.current.change((edit) => ({ ...edit, name: 'Renamed' })));
    expect(result.current.hasUnsaved()).toBe(true);
    await wait(AUTOSAVE_DELAY_MS);
    expect(result.current.hasUnsaved()).toBe(false);
  });
});

describe('beside somebody else who writes too', () => {
  const scene = (id: string, speech = ''): StoryboardScene => ({ id: `scene-${id}`, title: '', shows: '', speech });
  const START = storedDoc({ scenes: [scene('a'), scene('b')] });

  /** The server: merges a save as the store does, or refuses it. `hold`: the next answer waits until `release`. */
  function server(start = START) {
    let stored = start;
    let editions = [ORIGINAL];
    const reads: string[] = [];
    let readsHeld: (() => void)[] | null = null;
    let isOff = false;
    let time = Date.parse('2026-12-02T10:00:00.000Z');
    const bodies: StoryboardSave[] = [];
    const held: (() => void)[] = [];
    let isHeld = false;
    const lost: boolean[] = [];
    const next = (change: Partial<StoryboardDoc>): StoryboardDoc => (stored = { ...stored, ...change, updatedAt: new Date((time += 1000)).toISOString() });
    fakeApi({
      [GET]: (_init, url) => {
        reads.push(url);
        if (isOff) return Promise.reject(new TypeError('offline'));
        const response = jsonResponse(new URL(url, 'http://localhost').searchParams.get('since') === stored.updatedAt ? { unchanged: true } : { doc: stored, editionId: 'e1', editions });
        const held = readsHeld;
        return held === null ? response : new Promise<Response>((resolve) => held.push(() => resolve(response)));
      },
      [PUT]: (init) => {
        const body = JSON.parse(String(init?.body)) as StoryboardSave;
        bodies.push(body);
        const loss = lost.shift();
        if (loss === false || isOff) return Promise.reject(new TypeError('offline'));
        const { conflicts } = mergeEdits(body.base ?? {}, body, stored, 'mine', body.unsure);
        const response = conflicts.length > 0 ? jsonResponse({ error: 'Changed.', parts: conflicts }, 409) : jsonResponse({ doc: next(savedIn(stored, init)) });
        if (!isHeld) return loss ? Promise.reject(new TypeError('offline')) : response;
        isHeld = false;
        return new Promise<Response>((resolve, reject) => held.push(() => (loss ? reject(new TypeError('offline')) : resolve(response))));
      },
    });
    return {
      bodies,
      bases: () => bodies.map(({ base }) => base),
      stored: () => stored,
      reads,
      variants: (all: (typeof ORIGINAL)[]) => void (editions = all),
      off: (now: boolean) => void (isOff = now),
      holdReads: () => void (readsHeld = []),
      releaseReads: async () => {
        const answers = readsHeld ?? [];
        readsHeld = null;
        answers.forEach((answer) => answer());
        await settle();
      },
      outside: next,
      hold: () => void (isHeld = true),
      /** The next save gets no answer, though it was written, or was not. */
      lose: (isWritten: boolean) => void lost.push(isWritten),
      release: async () => {
        held.splice(0).forEach((answer) => answer());
        await settle();
      },
    };
  }
  async function open() {
    const page = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    const { result } = page;
    return {
      result,
      unmount: page.unmount,
      say: (id: string, speech: string) => act(() => result.current.change((edit) => ({ ...edit, scenes: edit.scenes.map((one) => (one.id === `scene-${id}` ? { ...one, speech } : one)) }))),
      call: (name: string) => act(() => result.current.change((edit) => ({ ...edit, name }))),
      speeches: () => result.current.doc?.scenes.map(({ speech }) => speech),
    };
  }
  const said = (a: string, b: string) => ({ scenes: [scene('a', a), scene('b', b)] });

  it('names the changed part only, and in the next save the value of the first', async () => {
    const { bases } = server();
    const page = await open();
    page.say('a', 'One');
    await wait(AUTOSAVE_DELAY_MS);
    page.say('a', 'Two');
    await wait(AUTOSAVE_DELAY_MS);
    expect(bases()).toEqual([{ 'scene:scene-a': scene('a') }, { 'scene:scene-a': scene('a', 'One') }]);
    expect(page.result.current.save).toEqual({ kind: 'saved' });
  });

  it('typing during a save: the save after it starts from what was sent', async () => {
    const api = server();
    const page = await open();
    api.hold();
    page.say('a', 'One');
    await wait(AUTOSAVE_DELAY_MS);
    page.say('a', 'One two');
    await api.release();
    expect(api.bases()[1]).toEqual({ 'scene:scene-a': scene('a', 'One') });
    expect(page.speeches()).toEqual(['One two', '']);
    expect(api.stored().scenes[0]?.speech).toBe('One two');
  });

  it('shows an outside change that comes with the answer, and does not send it back as its own', async () => {
    const api = server();
    const page = await open();
    api.outside(said('', 'Outside'));
    page.say('a', 'Page');
    await wait(AUTOSAVE_DELAY_MS);
    expect(page.speeches()).toEqual(['Page', 'Outside']);
    page.call('New');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bases()[1]).toEqual({ name: 'Q3 review' });
  });

  it('a document taken over while a change waits: the save is made of the page as it is then', async () => {
    const api = server();
    const page = await open();
    page.say('a', 'Page');
    act(() => page.result.current.adopt(api.outside(said('', 'Outside'))));
    expect(page.speeches()).toEqual(['Page', 'Outside']);
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bodies[0]).toMatchObject({ scenes: [{ speech: 'Page' }, { speech: 'Outside' }], base: { 'scene:scene-a': scene('a') } });
    expect(page.result.current.save).toEqual({ kind: 'saved' });
  });

  it('an outside change of the scene that is being typed: the words stay, and each save is a conflict', async () => {
    const api = server();
    const page = await open();
    page.say('a', 'Page');
    act(() => page.result.current.adopt(api.outside(said('Outside', ''))));
    expect(page.speeches()).toEqual(['Page', '']);
    await wait(AUTOSAVE_DELAY_MS);
    expect(page.result.current.save).toEqual({ kind: 'conflict', parts: ['scene:scene-a'] });
    expect([page.result.current.hasUnsaved(), page.result.current.isSaved()]).toEqual([true, false]);
    page.say('a', 'Page 2');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bases()).toEqual([{ 'scene:scene-a': scene('a') }, { 'scene:scene-a': scene('a') }]);
    expect(page.result.current.save).toEqual({ kind: 'conflict', parts: ['scene:scene-a'] });
    expect(page.speeches()).toEqual(['Page 2', '']);
    expect(api.stored().scenes[0]?.speech).toBe('Outside');
  });

  it('a late answer after a restore: the restore stays, and the next save starts from what was sent', async () => {
    const api = server();
    const page = await open();
    api.hold();
    page.say('a', 'One');
    await wait(AUTOSAVE_DELAY_MS);
    act(() => page.result.current.adopt(api.outside({ currentVersionId: null })));
    await api.release();
    expect(page.result.current.doc?.currentVersionId).toBeNull();
    page.say('a', 'Two');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bases()[1]).toEqual({ 'scene:scene-a': scene('a', 'One') });
    expect(page.result.current.save).toEqual({ kind: 'saved' });
  });

  it('a version kept while a save is under way: the words, the version and its marks are there', async () => {
    const api = server();
    const page = await open();
    api.hold();
    page.say('a', 'One');
    await wait(AUTOSAVE_DELAY_MS);
    const v1 = START.versions[0] as StoryboardDoc['versions'][0];
    const approvals = [{ versionId: 'v2', frameId: 'p1', at: '2026-12-02T10:00:00.000Z' }];
    act(() => page.result.current.adopt(api.outside({ versions: [v1, { ...v1, id: 'v2', answerFile: 'v2.answer.json' }], currentVersionId: 'v2', approvals })));
    await api.release();
    expect(page.result.current.doc).toMatchObject({ currentVersionId: 'v2', approvals, scenes: [{ speech: 'One' }, {}] });
    page.call('New');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bodies[1]).toMatchObject({ approvals, knownVersionId: 'v2', base: { name: 'Q3 review' } });
  });

  it('another kind of look from the variants is no change of the page', async () => {
    const api = server();
    const page = await open();
    const other = { ...ORIGINAL, id: 'e2', name: 'Other' };
    act(() => page.result.current.setEditions([ORIGINAL, other]));
    act(() => page.result.current.setEditions([{ ...ORIGINAL, hasOwnLook: true, look: { ...ORIGINAL.look, font: 'lora' } }, other]));
    expect(page.result.current.doc?.settings.font).toBe('lora');
    page.call('New');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bodies[0]).toMatchObject({ hasOwnLook: true, base: { name: 'Q3 review' } });
    expect(Object.keys(api.bodies[0]?.base ?? {})).toEqual(['name']);
  });

  it('a name with a blank at its end stays as it is typed', async () => {
    const api = server();
    const page = await open();
    page.call('Q3 ');
    await wait(AUTOSAVE_DELAY_MS);
    act(() => page.result.current.adopt(api.outside({ name: 'Q3' })));
    expect(page.result.current.doc?.name).toBe('Q3 ');
    page.call('Q3 plan');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.stored().name).toBe('Q3 plan');
  });

  describe.each([['was written', true], ['was not written', false]])('a save without an answer that %s', (_name, isWritten) => {
    it('more typed in the same scene: saved, and nothing is unsure after it', async () => {
      const api = server();
      const page = await open();
      api.lose(isWritten);
      page.say('a', 'One');
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.save.kind).toBe('failed');
      page.say('a', 'One two');
      await wait(AUTOSAVE_DELAY_MS);
      expect(api.bodies.at(-1)).toMatchObject({ base: { 'scene:scene-a': scene('a') }, unsure: { 'scene:scene-a': [scene('a', 'One')] } });
      expect(page.result.current.save).toEqual({ kind: 'saved' });
      expect(api.stored().scenes[0]?.speech).toBe('One two');
      page.call('New');
      await wait(AUTOSAVE_DELAY_MS);
      expect(api.bodies.at(-1)?.base).toEqual({ name: 'Q3 review' });
      expect(api.bodies.at(-1)).not.toHaveProperty('unsure');
    });

    it('typed back to the old text: that is what is saved', async () => {
      const api = server();
      const page = await open();
      api.lose(isWritten);
      page.say('a', 'One');
      await wait(AUTOSAVE_DELAY_MS);
      page.say('a', '');
      await wait(AUTOSAVE_DELAY_MS);
      expect([page.result.current.save.kind, page.speeches(), api.stored().scenes[0]?.speech]).toEqual(['saved', ['', ''], '']);
    });

    it('with a new scene that is then deleted: it stays away', async () => {
      const api = server();
      const page = await open();
      api.lose(isWritten);
      act(() => page.result.current.change((edit) => ({ ...edit, scenes: [...edit.scenes, scene('n', 'New')] })));
      await wait(AUTOSAVE_DELAY_MS);
      act(() => page.result.current.change((edit) => ({ ...edit, scenes: edit.scenes.filter(({ id }) => id !== 'scene-n') })));
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.save).toEqual({ kind: 'saved' });
      expect([page.result.current.doc?.scenes.length, api.stored().scenes.length]).toEqual([2, 2]);
    });

    it('two in a row, then saved', async () => {
      const api = server();
      const page = await open();
      api.lose(isWritten);
      api.lose(isWritten);
      for (const words of ['One', 'Two', 'Three']) {
        page.say('a', words);
        await wait(AUTOSAVE_DELAY_MS);
      }
      expect(api.bodies.at(-1)?.unsure).toEqual({ 'scene:scene-a': [scene('a', 'One'), scene('a', 'Two')] });
      expect([page.result.current.save.kind, api.stored().scenes[0]?.speech]).toEqual(['saved', 'Three']);
    });

    it('a real change of the scene by somebody else is still a conflict', async () => {
      const api = server();
      const page = await open();
      api.lose(isWritten);
      page.say('a', 'One');
      await wait(AUTOSAVE_DELAY_MS);
      api.outside(said('Harness', ''));
      page.say('a', 'One two');
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.save).toEqual({ kind: 'conflict', parts: ['scene:scene-a'] });
      expect([page.speeches()?.[0], api.stored().scenes[0]?.speech]).toEqual(['One two', 'Harness']);
    });

    it('left before the answer fails: the last words are saved', async () => {
      const api = server();
      const page = await open();
      api.lose(isWritten);
      if (isWritten) api.hold();
      page.say('a', 'One');
      // Sent in the same moment as the page is left, so that the answer comes after it.
      act(() => void page.result.current.flush());
      page.say('a', 'One two');
      page.unmount();
      await api.release();
      expect(api.bodies.at(-1)?.unsure).toEqual({ 'scene:scene-a': [scene('a', 'One')] });
      expect(api.stored().scenes[0]?.speech).toBe('One two');
    });
  });

  it('a save that the server clearly did not write makes nothing unsure', async () => {
    const api = server();
    const page = await open();
    const inner = globalThis.fetch;
    vi.stubGlobal('fetch', () => Promise.resolve(jsonResponse({ error: 'Log in first.' }, 401)));
    page.say('a', 'One');
    await wait(AUTOSAVE_DELAY_MS);
    vi.stubGlobal('fetch', inner);
    page.say('a', 'Two');
    await wait(AUTOSAVE_DELAY_MS);
    expect(api.bodies).toHaveLength(1);
    expect(api.bodies[0]).not.toHaveProperty('unsure');
    expect(page.result.current.save).toEqual({ kind: 'saved' });
  });

  it('left during a save with a change after it: both are saved, the second from what the first sent', async () => {
    const api = server();
    const page = await open();
    api.hold();
    page.say('a', 'One');
    await wait(AUTOSAVE_DELAY_MS);
    page.say('a', 'One two');
    page.unmount();
    await api.release();
    expect(api.bases()[1]).toEqual({ 'scene:scene-a': scene('a', 'One') });
    expect(api.stored().scenes[0]?.speech).toBe('One two');
  });

  it('another storyboard in the same place: the last change goes to the one it was made in', async () => {
    const other = 'other-1a2b3c';
    const urls: string[] = [];
    const base = server();
    const inner = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') urls.push(url);
      return url.includes(other) ? Promise.resolve(jsonResponse({ doc: { ...START, id: other, name: 'Other' }, editionId: 'e1', editions: [ORIGINAL] })) : inner(url, init);
    });
    const { result, rerender } = renderHook(({ id }) => useStoryboard(id), { initialProps: { id: DOC_ID } });
    await settle();
    base.hold();
    act(() => result.current.change((edit) => ({ ...edit, name: 'A' })));
    await wait(AUTOSAVE_DELAY_MS);
    act(() => result.current.change((edit) => ({ ...edit, name: 'AB' })));
    rerender({ id: other });
    await settle();
    expect(result.current.doc?.name).toBe('Other');
    await base.release();
    expect(base.stored().name).toBe('AB');
    expect(urls.every((url) => url.includes(DOC_ID))).toBe(true);
    expect(result.current.doc?.name).toBe('Other');
  });

  describe('a look', () => {
    it('takes a scene over without a save, and then says nothing new came', async () => {
      const api = server();
      const page = await open();
      api.outside(said('', 'Outside'));
      await wait(LOOK_EVERY_MS);
      expect(page.speeches()).toEqual(['', 'Outside']);
      expect([page.result.current.save.kind, api.bodies.length]).toEqual(['saved', 0]);
      const { doc } = page.result.current;
      await wait(LOOK_EVERY_MS);
      expect(api.reads.at(-1)).toContain(`since=${encodeURIComponent(api.stored().updatedAt)}`);
      expect(page.result.current.doc).toBe(doc);
      page.say('a', 'Mine');
      await wait(AUTOSAVE_DELAY_MS);
      expect(api.bases()).toEqual([{ 'scene:scene-a': scene('a') }]);
    });

    it('there is none while something is unsaved', async () => {
      const api = server();
      const page = await open();
      api.lose(false);
      page.say('a', 'Mine');
      await wait(LOOK_EVERY_MS * 2);
      expect(page.result.current.save.kind).toBe('failed');
      expect(api.reads).toHaveLength(1);
    });

    it('words typed while it is under way stay', async () => {
      const api = server();
      const page = await open();
      api.outside(said('Outside', 'Outside'));
      api.holdReads();
      await wait(LOOK_EVERY_MS);
      page.say('a', 'Mine');
      await api.releaseReads();
      expect(page.speeches()?.[0]).toBe('Mine');
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.conflict).toEqual(['scene:scene-a']);
      expect(page.speeches()?.[0]).toBe('Mine');
    });

    it('says nothing when it fails or the storyboard is gone', async () => {
      const api = server();
      const page = await open();
      const { doc } = page.result.current;
      api.off(true);
      await wait(LOOK_EVERY_MS);
      vi.stubGlobal('fetch', () => Promise.resolve(jsonResponse({ error: 'No such storyboard.' }, 404)));
      await wait(LOOK_EVERY_MS);
      expect(page.result.current).toMatchObject({ loadError: null, conflict: null, save: { kind: 'saved' } });
      expect(page.result.current.doc).toBe(doc);
    });

    it('brings the variants along, also when a save of the page came after them', async () => {
      const api = server();
      const page = await open();
      api.variants([ORIGINAL, { ...ORIGINAL, id: 'e2', name: 'Other' }]);
      api.outside({});
      page.say('a', 'Mine');
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.editions).toHaveLength(1);
      await wait(LOOK_EVERY_MS);
      expect(page.result.current.editions.map(({ name }) => name)).toEqual(['Original', 'Other']);
    });
  });

  describe('takeOver', () => {
    const takeOver = async (page: Awaited<ReturnType<typeof open>>) => {
      let answer: string | null = null;
      await act(async () => {
        const asked = page.result.current.takeOver().then((reason) => (answer = reason));
        await vi.advanceTimersByTimeAsync(0);
        await asked;
      });
      return answer;
    };
    /** Both scenes changed here, scene a outside too. */
    async function inConflict() {
      const api = server();
      const page = await open();
      page.say('a', 'Mine a');
      page.say('b', 'Mine b');
      api.outside(said('Outside a', ''));
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.conflict).toEqual(['scene:scene-a']);
      return { api, page };
    }

    it('takes the part in conflict over, keeps the other change, and ends saved', async () => {
      const { api, page } = await inConflict();
      expect(await takeOver(page)).toBeNull();
      expect(page.result.current.conflict).toBeNull();
      expect(page.speeches()).toEqual(['Outside a', 'Mine b']);
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.save).toEqual({ kind: 'saved' });
      expect(api.bases().at(-1)).toEqual({ 'scene:scene-b': scene('b') });
      expect(api.stored().scenes.map(({ speech }) => speech)).toEqual(['Outside a', 'Mine b']);
    });

    it('a part that came into conflict after the bar keeps the words, and is named next', async () => {
      const { api, page } = await inConflict();
      api.outside(said('Outside a', 'Outside b'));
      await takeOver(page);
      expect(page.speeches()).toEqual(['Outside a', 'Mine b']);
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.conflict).toEqual(['scene:scene-b']);
      await takeOver(page);
      await wait(AUTOSAVE_DELAY_MS);
      expect([page.speeches(), page.result.current.save.kind]).toEqual([['Outside a', 'Outside b'], 'saved']);
    });

    it('after a lost save: the part that was given up is not unsure any more', async () => {
      const api = server();
      const page = await open();
      api.lose(false);
      page.say('a', 'Mine a');
      page.say('b', 'Mine b');
      await wait(AUTOSAVE_DELAY_MS);
      api.outside(said('Outside a', ''));
      act(() => page.result.current.retry());
      await settle();
      expect(page.result.current.conflict).toEqual(['scene:scene-a']);
      await takeOver(page);
      // Changed outside once more: no change of the page is left in it.
      api.outside(said('Outside again', ''));
      await wait(AUTOSAVE_DELAY_MS);
      expect(api.bodies.at(-1)).toMatchObject({ base: { 'scene:scene-b': scene('b') }, unsure: { 'scene:scene-b': [scene('b', 'Mine b')] } });
      expect(Object.keys(api.bodies.at(-1)?.base ?? {})).toEqual(['scene:scene-b']);
      expect([page.speeches(), page.result.current.save.kind]).toEqual([['Outside again', 'Mine b'], 'saved']);
    });

    it('a changed look stays when the variant got another kind of look outside', async () => {
      const { api, page } = await inConflict();
      const other = { ...ORIGINAL, id: 'e2', name: 'Other' };
      act(() => page.result.current.change((edit) => ({ ...edit, settings: { ...edit.settings, font: 'lora' } })));
      api.variants([{ ...ORIGINAL, hasOwnLook: true }, other]);
      api.outside({});
      await takeOver(page);
      await wait(AUTOSAVE_DELAY_MS);
      expect(page.result.current.doc?.settings.font).toBe('lora');
      expect(api.bodies.at(-1)).toMatchObject({ hasOwnLook: true, base: { 'settings.font': START.settings.font } });
    });

    it('without a connection changes nothing and says why; without the storyboard too', async () => {
      const { api, page } = await inConflict();
      api.off(true);
      expect(await takeOver(page)).toBe('No connection to the app.');
      vi.stubGlobal('fetch', () => Promise.resolve(jsonResponse({ error: 'No such storyboard.' }, 404)));
      expect(await takeOver(page)).toBe('This storyboard no longer exists.');
      expect(page.speeches()).toEqual(['Mine a', 'Mine b']);
      expect(page.result.current.conflict).toEqual(['scene:scene-a']);
    });

    it('the conflict stays while the person types on, and goes with a save that works', async () => {
      const { api, page } = await inConflict();
      page.say('a', 'Mine more');
      expect([page.result.current.save.kind, page.result.current.conflict]).toEqual(['waiting', ['scene:scene-a']]);
      api.outside(said('', ''));
      await wait(AUTOSAVE_DELAY_MS);
      expect([page.result.current.save.kind, page.result.current.conflict]).toEqual(['saved', null]);
      expect(api.stored().scenes[0]?.speech).toBe('Mine more');
    });
  });

  it('more than 40 scenes from both sides: all are kept, and the page says what to do', async () => {
    const many = Array.from({ length: 39 }, (_, index) => scene(`s${index}`));
    const api = server(storedDoc({ scenes: many }));
    const page = await open();
    act(() => page.result.current.change((edit) => ({ ...edit, scenes: [...edit.scenes, scene('mine', 'Mine')] })));
    api.outside({ scenes: [...many, scene('outside', 'Outside')] });
    // The store refuses what is too long, which the fake does not.
    const inner = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (init?.method === 'PUT' ? Promise.resolve(jsonResponse({ error: 'Changed.', parts: ['scenes'] }, 409)) : inner(url, init)));
    await wait(AUTOSAVE_DELAY_MS);
    expect(page.result.current.conflict).toEqual(['scenes']);
    await act(async () => void (await page.result.current.takeOver()));
    await wait(AUTOSAVE_DELAY_MS);
    expect(page.result.current.save).toEqual({ kind: 'refused', message: 'Not saved: a storyboard can have 40 scenes. Delete one.' });
    expect(page.speeches()?.filter(Boolean).sort()).toEqual(['Mine', 'Outside']);
    vi.stubGlobal('fetch', inner);
    act(() => page.result.current.change((edit) => ({ ...edit, scenes: edit.scenes.slice(1) })));
    await wait(AUTOSAVE_DELAY_MS);
    expect([page.result.current.save.kind, api.stored().scenes.length]).toEqual(['saved', 40]);
  });
});
