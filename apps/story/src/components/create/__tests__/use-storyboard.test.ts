// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardSave } from '@/lib/storyboard-doc';
import { AUTOSAVE_DELAY_MS } from '../autosave';
import { useStoryboard } from '../use-storyboard';
import { DOC_ID, fakeApi, jsonResponse, savedIn, storedDoc } from './fake-api';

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

  it('shows a change at once and PUTs the five fields and the newest version it knows, never the current one', async () => {
    const api = fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }), [PUT]: () => jsonResponse({ doc: storedDoc({ name: 'Renamed' }) }) });
    const { result } = renderHook(() => useStoryboard(DOC_ID));
    await settle();
    act(() => result.current.change((edit) => ({ ...edit, name: 'Renamed' })));
    expect(result.current.doc?.name).toBe('Renamed');
    expect(result.current.save).toEqual({ kind: 'waiting' });
    await wait(AUTOSAVE_DELAY_MS);
    const put = api.calls.find((call) => call.method === 'PUT');
    expect(Object.keys(put?.body as object).sort()).toEqual(['approvals', 'knownVersionId', 'name', 'notes', 'scenes', 'settings']);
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
