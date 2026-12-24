// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_VOICE, type SceneVoice, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import type { VoiceRunAsk, VoiceRunState } from '@/lib/voice-run';
import { NOT_SAVED } from '../use-create-run';
import { VOICE_POLL_MS, useStoryVoice } from '../use-story-voice';
import { fetchJoinedSound } from '../voice-api';
import { DOC_ID, fakeApi, jsonResponse, type FakeRoute } from './fake-api';

const VOICE = `/api/storyboards/${DOC_ID}/voice`;
const RUN_PATH = `${VOICE}/generate`;
const NO_CONNECTION = 'No connection to the app.';
const ASK: VoiceRunAsk = { voice: 'Charon', sceneIds: ['scene-1', 'scene-2'], recordingsMade: 0 };

/** A voice with one generated recording per scene, in order. */
function viewOf(...sceneIds: string[]): VoiceView {
  const recordings = sceneIds.map((_, index) => ({ id: `r${index + 1}`, source: 'generated' as const, name: 'Scene', spokenText: 'Hello.', voiceName: 'Charon', durationSeconds: 1 }));
  const scenes = Object.fromEntries(sceneIds.map((id, index): [string, SceneVoice] => [id, { generated: [{ recordingId: `r${index + 1}`, fromSeconds: 0, toSeconds: 1 }], use: 'generated' }]));
  return { voice: { ...EMPTY_VOICE, recordings, recordingsMade: recordings.length, scenes }, transcripts: {} };
}
const runOf = (over: Partial<VoiceRunState> = {}): VoiceRunState => ({ startedAt: 1, total: 2, done: [], failed: [], status: 'running', isWaiting: false, message: null, ...over });

/** What the server has now; the test changes it. */
interface Server {
  view: VoiceView;
  run: VoiceRunState | null;
  isGone: boolean;
}

async function show(first: Partial<Server> = {}, routes: Record<string, FakeRoute> = {}, save: { flush?: () => Promise<void>; hasUnsaved?: () => boolean } = {}) {
  const server: Server = { view: viewOf(), run: null, isGone: false, ...first };
  const online = (answer: () => Response): FakeRoute => () => {
    if (server.isGone) throw new TypeError('Failed to fetch');
    return answer();
  };
  const api = fakeApi({
    [`GET ${VOICE}`]: online(() => jsonResponse(server.view)),
    [`GET ${RUN_PATH}`]: online(() => jsonResponse({ run: server.run })),
    [`POST ${RUN_PATH}`]: online(() => jsonResponse({ run: (server.run = runOf()) }, 202)),
    [`DELETE ${RUN_PATH}`]: online(() => jsonResponse({ run: (server.run = runOf({ ...server.run, status: 'stopping' })) })),
    [`PATCH ${VOICE}`]: online(() => jsonResponse({ voice: server.view.voice })),
    ...routes,
  });
  const flush = vi.fn(save.flush ?? (async () => undefined));
  const hook = renderHook(() => useStoryVoice({ storyboardId: DOC_ID, flush, hasUnsaved: save.hasUnsaved ?? (() => false) }));
  await rest();
  const count = (call: string): number => api.calls.filter(({ method, path }) => `${method} ${path}` === call).length;
  return { server, api, flush, hook, count, now: () => hook.result.current };
}
const rest = (ms = 0): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const poll = (): Promise<void> => rest(VOICE_POLL_MS);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('reading the voice', () => {
  it('loads it on mount', async () => {
    const view = viewOf('scene-1');
    const { now, count } = await show({ view });
    expect(now()).toMatchObject({ status: 'ready', view, loadMessage: null, settled: { view, revision: 0 }, run: null, isStarting: false, runMessage: null });
    await rest(10 * VOICE_POLL_MS);
    expect([count(`GET ${VOICE}`), count(`GET ${RUN_PATH}`)]).toEqual([1, 1]);
  });

  it('says why it could not be read, and reads again on reload', async () => {
    const { server, now } = await show({ isGone: true });
    expect(now()).toMatchObject({ status: 'failed', view: null, loadMessage: NO_CONNECTION, settled: { view: null, revision: 0 } });
    server.isGone = false;
    act(() => now().reload());
    expect(now()).toMatchObject({ status: 'loading', view: null, loadMessage: null });
    await rest();
    expect(now()).toMatchObject({ status: 'ready', view: viewOf(), settled: { view: viewOf(), revision: 0 } });
  });

  it('refuses an answer that is no voice', async () => {
    const { now } = await show({}, { [`GET ${VOICE}`]: () => jsonResponse({ voice: { schema: 9 } }) });
    expect(now()).toMatchObject({ status: 'failed', loadMessage: 'The voice could not be read.' });
  });

  it('drops the late answer of an older read', async () => {
    const answers: ((view: VoiceView) => void)[] = [];
    const { now } = await show({}, { [`GET ${VOICE}`]: () => new Promise((resolve) => answers.push((view) => resolve(jsonResponse(view)))) });
    act(() => now().reload());
    answers[1](viewOf('scene-1', 'scene-2'));
    await rest();
    answers[0](viewOf());
    await rest();
    expect(now().view).toEqual(viewOf('scene-1', 'scene-2'));
  });
});

describe('what Review plays, after the voice is read again', () => {
  const words = { words: [], durationSeconds: 1 };
  /** Scene 1 plays r1; r2 is a take that no scene names. */
  const withTake = (): VoiceView => {
    const { voice } = viewOf('scene-1');
    const take = { id: 'r2', source: 'microphone' as const, name: 'Take', durationSeconds: 1 };
    return { voice: { ...voice, recordings: [...voice.recordings, take], recordingsMade: 2 }, transcripts: {} };
  };
  async function readAgain(next: (view: VoiceView) => VoiceView) {
    const shown = await show({ view: withTake() });
    const before = shown.now().settled;
    shown.server.view = next(withTake());
    act(() => shown.now().reload());
    await rest();
    expect(shown.now().view).toEqual(shown.server.view);
    return { before, after: shown.now().settled, view: shown.server.view };
  }
  const withVoice = (view: VoiceView, over: Partial<StoryVoice>): VoiceView => ({ ...view, voice: { ...view.voice, ...over } });

  it.each<[string, (view: VoiceView) => VoiceView]>([
    ['an unused recording more', (view) => withVoice(view, { recordings: [...view.voice.recordings, { id: 'r3', source: 'microphone', name: 'Other', durationSeconds: 1 }], recordingsMade: 3 })],
    ['an unused recording less', (view) => withVoice(view, { recordings: view.voice.recordings.slice(0, 1) })],
    ['an original file', (view) => withVoice(view, { recordings: view.voice.recordings.map((one) => ({ ...one, originalFile: `${one.id}.original.wav` })) })],
    ['words of an unused recording', (view) => ({ ...view, transcripts: { r2: words } })],
  ])('stays the same object with %s', async (_what, next) => {
    const { before, after } = await readAgain(next);
    expect(after).toBe(before);
  });

  it('gets the words of a used recording without opening anew', async () => {
    const { before, after, view } = await readAgain((read) => ({ ...read, transcripts: { r1: words } }));
    expect(after).not.toBe(before);
    expect(after).toEqual({ view, revision: before.revision });
  });

  it.each<[string, SceneVoice]>([
    ['other parts', { generated: [{ recordingId: 'r1', fromSeconds: 0, toSeconds: 0.5 }], use: 'generated' }],
    ['another kind in use', { generated: [{ recordingId: 'r1', fromSeconds: 0, toSeconds: 1 }], own: [{ recordingId: 'r2', fromSeconds: 0, toSeconds: 1 }], use: 'own' }],
  ])('is another one with %s', async (_what, scene) => {
    const { before, after, view } = await readAgain((read) => withVoice(read, { scenes: { 'scene-1': scene } }));
    expect(after).toEqual({ view, revision: before.revision + 1 });
  });
});

describe('a run', () => {
  it('that ended before the page came is not shown', async () => {
    const { now, count } = await show({ run: runOf({ status: 'done', done: ['scene-1'] }) });
    await poll();
    expect(now().run).toBeNull();
    expect(count(`GET ${RUN_PATH}`)).toBe(1);
  });

  it('that goes on is followed', async () => {
    const { server, now } = await show({ run: runOf() });
    expect(now().run).toEqual(runOf());
    server.run = runOf({ isWaiting: true });
    await poll();
    expect(now().run?.isWaiting).toBe(true);
  });

  it('is started after the words are saved', async () => {
    const order: string[] = [];
    const { now, api } = await show({}, {}, { flush: async () => void order.push('saved') });
    api.fetch.mockClear();
    await act(() => now().generate(ASK));
    expect(order).toEqual(['saved']);
    expect(api.calls.at(-1)).toMatchObject({ method: 'POST', path: RUN_PATH, body: ASK });
    expect(now()).toMatchObject({ run: runOf(), isStarting: false, runMessage: null });
  });

  it('is not started with words that are not saved', async () => {
    const { now, count } = await show({}, {}, { hasUnsaved: () => true });
    await act(() => now().generate(ASK));
    expect(now()).toMatchObject({ run: null, isStarting: false, runMessage: NOT_SAVED });
    expect(count(`POST ${RUN_PATH}`)).toBe(0);
  });

  it.each([
    [409, 'A voice is being made already.'],
    [400, 'None of these scenes needs a generated voice.'],
  ])('says why the server started nothing (%i)', async (status, error) => {
    const { now } = await show({}, { [`POST ${RUN_PATH}`]: () => jsonResponse({ error }, status) });
    await act(() => now().generate(ASK));
    expect(now()).toMatchObject({ run: null, isStarting: false, runMessage: error });
  });

  it('of another tab is followed, with the voice it has made so far', async () => {
    const { server, now, count } = await show({}, { [`POST ${RUN_PATH}`]: () => jsonResponse({ error: 'A voice is being made already.' }, 409) });
    server.run = runOf({ done: ['scene-1'] });
    server.view = viewOf('scene-1');
    await act(() => now().generate(ASK));
    expect(now()).toMatchObject({ run: server.run, isStarting: false, runMessage: null, view: server.view });
    server.run = runOf({ done: ['scene-1', 'scene-2'], status: 'done' });
    await poll();
    expect(now().run?.status).toBe('done');
    expect(count(`GET ${VOICE}`)).toBe(3);
  });

  it('of another tab that ended meanwhile: the voice is read again', async () => {
    const { server, now } = await show({}, { [`POST ${RUN_PATH}`]: () => jsonResponse({ error: 'A voice is being made already.' }, 409) });
    server.run = runOf({ done: ['scene-1'], status: 'done' });
    server.view = viewOf('scene-1');
    await act(() => now().generate(ASK));
    expect(now()).toMatchObject({ run: null, view: server.view });
  });

  it('is not started from an old voice: the voice is read again, and the page says why', async () => {
    const error = 'The voice was changed elsewhere. Check it here and try again.';
    const { server, now } = await show({}, { [`POST ${RUN_PATH}`]: () => jsonResponse({ error }, 409) });
    server.view = viewOf('scene-1');
    await act(() => now().generate(ASK));
    await rest();
    expect(now()).toMatchObject({ run: null, view: server.view, runMessage: error, isStarting: false, isOutdated: false });
  });

  it('is asked for once, also while it starts or runs', async () => {
    let save: () => void = () => undefined;
    const { now, count } = await show({}, {}, { flush: () => new Promise((resolve) => (save = resolve)) });
    act(() => void now().generate(ASK));
    expect(now().isStarting).toBe(true);
    await act(() => now().generate(ASK));
    save();
    await rest();
    expect(now().isStarting).toBe(false);
    await act(() => now().generate(ASK));
    expect(count(`POST ${RUN_PATH}`)).toBe(1);
  });

  it('reads the voice after each scene and at the end; what Review plays changes once', async () => {
    const { server, now, count } = await show({ view: viewOf('scene-1') });
    const before = now().settled;
    await act(() => now().generate(ASK));
    await poll();
    expect(count(`GET ${VOICE}`)).toBe(1);
    server.run = runOf({ done: ['scene-1'] });
    server.view = viewOf('scene-1', 'scene-2');
    await poll();
    expect(count(`GET ${VOICE}`)).toBe(2);
    expect(now().view).toEqual(server.view);
    expect(now().settled).toBe(before);
    server.run = runOf({ done: ['scene-1', 'scene-2'], status: 'done' });
    server.view = viewOf('scene-1', 'scene-2', 'scene-3');
    await poll();
    expect(count(`GET ${VOICE}`)).toBe(3);
    expect(now()).toMatchObject({ run: server.run, settled: { view: server.view, revision: 1 } });
    const asked = count(`GET ${RUN_PATH}`);
    await rest(10 * VOICE_POLL_MS);
    expect(count(`GET ${RUN_PATH}`)).toBe(asked);
  });

  it('that changed nothing leaves what Review plays', async () => {
    const { server, now } = await show({ view: viewOf('scene-1') });
    const before = now().settled;
    await act(() => now().generate(ASK));
    server.run = runOf({ status: 'done', failed: [{ sceneId: 'scene-1', message: 'Why.' }] });
    await poll();
    expect(now().run?.status).toBe('done');
    expect(now().settled).toBe(before);
  });

  it('that the server no longer knows was lost with a restart', async () => {
    const { server, now, count } = await show({ run: runOf() });
    server.run = null;
    server.view = viewOf('scene-1');
    await poll();
    expect(now().run).toBeNull();
    expect(now().runMessage).toMatch(/^The app was restarted while the voice was made\./);
    expect(now()).toMatchObject({ view: server.view, settled: { view: server.view, revision: 1 } });
    await rest(5 * VOICE_POLL_MS);
    expect(count(`GET ${RUN_PATH}`)).toBe(2);
  });

  it('is asked for again after failures; the third is told until an answer comes', async () => {
    const { server, now } = await show({ run: runOf() });
    server.isGone = true;
    await poll();
    await poll();
    expect(now().runMessage).toBeNull();
    await poll();
    expect(now()).toMatchObject({ run: runOf(), runMessage: NO_CONNECTION });
    server.isGone = false;
    await poll();
    expect(now().runMessage).toBeNull();
  });

  it('is stopped, and followed to its end', async () => {
    const { server, now, count } = await show({ run: runOf() });
    await act(() => now().stop());
    expect(now().run?.status).toBe('stopping');
    server.run = runOf({ status: 'done', done: ['scene-1'] });
    await poll();
    expect(now().run?.status).toBe('done');
    await act(() => now().stop());
    expect(count(`DELETE ${RUN_PATH}`)).toBe(1);
  });

  it('goes on when stopping fails', async () => {
    const { now } = await show({ run: runOf() }, { [`DELETE ${RUN_PATH}`]: () => jsonResponse({ error: 'Why.' }, 500) });
    await act(() => now().stop());
    expect(now()).toMatchObject({ run: runOf(), runMessage: 'Why.' });
    await poll();
    expect(now().runMessage).toBe('Why.');
  });

  it('takes back only the lost connection when the app answers again, not the message of Stop', async () => {
    const { server, now } = await show({ run: runOf() }, { [`DELETE ${RUN_PATH}`]: () => jsonResponse({ error: 'Why.' }, 500) });
    await act(() => now().stop());
    server.isGone = true;
    await rest(3 * VOICE_POLL_MS);
    expect(now().runMessage).toBe(NO_CONNECTION);
    server.isGone = false;
    await poll();
    expect(now().runMessage).toBe('Why.');
    server.run = runOf({ status: 'done' });
    await poll();
    expect(now().runMessage).toBeNull();
  });
});

describe('after a run the voice is old until it is read', () => {
  /** The first read of the voice is answered at once, each later one when the test says so. */
  async function heldReads(routes: Record<string, FakeRoute> = {}, run: VoiceRunState | null = runOf()) {
    const answers: ((response: Response) => void)[] = [];
    let isFirst = true;
    const shown = await show({ run }, {
      [`GET ${VOICE}`]: () => {
        if (!isFirst) return new Promise<Response>((resolve) => answers.push(resolve));
        isFirst = false;
        return jsonResponse(viewOf());
      },
      ...routes,
    });
    const answer = async (response: Response): Promise<void> => {
      answers.shift()?.(response);
      await rest();
    };
    return { ...shown, answer };
  }

  it.each<[string, VoiceRunState | null]>([
    ['is done', runOf({ status: 'done', done: ['scene-1'] })],
    ['was stopped or failed without a new voice', runOf({ status: 'done' })],
    ['was lost with a restart', null],
  ])('when it %s', async (_how, end) => {
    const { server, now, answer } = await heldReads();
    expect(now().isOutdated).toBe(false);
    server.run = end;
    await poll();
    expect(now()).toMatchObject({ run: end, isOutdated: true });
    await answer(jsonResponse(viewOf('scene-1')));
    expect(now()).toMatchObject({ isOutdated: false, view: viewOf('scene-1') });
  });

  it('when Stop finds it ended', async () => {
    const { now, answer } = await heldReads({ [`DELETE ${RUN_PATH}`]: () => jsonResponse({ run: runOf({ status: 'done' }) }) });
    await act(() => now().stop());
    expect(now()).toMatchObject({ run: { status: 'done' }, isOutdated: true });
    await answer(jsonResponse(viewOf()));
    expect(now().isOutdated).toBe(false);
  });

  it('when another tab was first: there is no moment in between', async () => {
    let answerRun: (response: Response) => void = () => undefined;
    let isFirst = true;
    const { now, answer } = await heldReads({
      [`POST ${RUN_PATH}`]: () => jsonResponse({ error: 'Taken.' }, 409),
      [`GET ${RUN_PATH}`]: () => {
        if (!isFirst) return new Promise<Response>((resolve) => (answerRun = resolve));
        isFirst = false;
        return jsonResponse({ run: null });
      },
    });
    act(() => void now().generate(ASK));
    await rest();
    expect(now()).toMatchObject({ isStarting: true, isOutdated: false, runMessage: 'Taken.' });
    answerRun(jsonResponse({ run: runOf({ status: 'done' }) }));
    await rest();
    expect(now()).toMatchObject({ isStarting: false, isOutdated: true });
    await answer(jsonResponse(viewOf('scene-1')));
    expect(now().isOutdated).toBe(false);
  });

  it('also when Try again reads it once more meanwhile: the dropped answer unlocks nothing', async () => {
    const { server, now, answer } = await heldReads();
    server.run = runOf({ status: 'done', done: ['scene-1'] });
    await poll();
    act(() => now().reload());
    await answer(jsonResponse(viewOf('scene-1')));
    expect(now()).toMatchObject({ isOutdated: true, view: viewOf() });
    await answer(jsonResponse(viewOf('scene-1')));
    expect(now()).toMatchObject({ isOutdated: false, view: viewOf('scene-1') });
  });

  it('and no longer when it cannot be read', async () => {
    const { server, now, answer } = await heldReads();
    server.run = runOf({ status: 'done' });
    await poll();
    await answer(jsonResponse({ error: 'Why.' }, 500));
    expect(now()).toMatchObject({ isOutdated: false, status: 'failed', loadMessage: 'Why.' });
  });
});

describe('a copied scene', () => {
  const part = (recordingId: string) => [{ recordingId, fromSeconds: 0, toSeconds: 1 }];
  const both = (): VoiceView => {
    const { voice } = viewOf('scene-1');
    const own = { id: 'r2', source: 'microphone' as const, name: 'Take', durationSeconds: 1 };
    const changed: StoryVoice = { ...voice, recordings: [...voice.recordings, own], recordingsMade: 2, scenes: { 'scene-1': { generated: part('r1'), own: part('r2'), use: 'own' } } };
    return { voice: changed, transcripts: {} };
  };

  it('gets both kinds and the one in use', async () => {
    const { server, now, api } = await show({ view: both() });
    const scene = server.view.voice.scenes['scene-1'];
    server.view = { ...server.view, voice: { ...server.view.voice, scenes: { 'scene-1': scene, 'scene-9': scene } } };
    act(() => now().copyScene('scene-1', 'scene-9'));
    await rest();
    expect(api.calls.find(({ method }) => method === 'PATCH')?.body).toEqual({ scenes: { 'scene-9': scene } });
    expect(now().view).toEqual(server.view);
    expect(now().settled.revision).toBe(1);
  });

  it('gets nothing from a scene without a voice', async () => {
    const { now, count } = await show({ view: viewOf('scene-1') });
    act(() => now().copyScene('scene-2', 'scene-9'));
    await rest();
    expect(count(`PATCH ${VOICE}`)).toBe(0);
  });

  it('has no voice when the server refuses, and nothing else changes', async () => {
    const view = viewOf('scene-1');
    const { now } = await show({ view }, { [`PATCH ${VOICE}`]: () => jsonResponse({ error: 'Changed.' }, 409) });
    const before = now();
    act(() => now().copyScene('scene-1', 'scene-9'));
    await rest();
    expect(now()).toMatchObject({ status: 'ready', view, runMessage: null, loadMessage: null });
    expect(now().settled).toBe(before.settled);
  });
});

describe('reading and changing for the recordings', () => {
  it('reads again without a word of loading, also after a failure', async () => {
    const { server, now, hook } = await show({ isGone: true });
    expect(now().status).toBe('failed');
    const statuses = new Set<string>();
    server.isGone = false;
    server.view = viewOf('scene-1');
    const reading = now().refresh();
    hook.rerender();
    statuses.add(now().status);
    await act(() => reading);
    statuses.add(now().status);
    expect([...statuses]).toEqual(['failed', 'ready']);
    expect(now()).toMatchObject({ view: server.view, isOutdated: false });
  });

  it('sends other parts, then reads the voice', async () => {
    const { server, now, api } = await show();
    server.view = viewOf('scene-1');
    const changes = { 'scene-1': { own: null, use: 'generated' as const } };
    api.calls.length = 0;
    await act(() => now().changeScenes(changes));
    expect(api.calls.map(({ method, body }) => [method, body])).toEqual([['PATCH', { scenes: changes }], ['GET', undefined]]);
    expect(now().view).toEqual(server.view);
  });

  it('rejects with the sentence of the route after it has read the voice', async () => {
    const { server, now } = await show({}, { [`PATCH ${VOICE}`]: () => jsonResponse({ error: 'That recording is gone.' }, 409) });
    server.view = viewOf('scene-1');
    let message = '';
    await act(() => now().changeScenes({ 'scene-1': { own: null } }).catch((error: Error) => void (message = error.message)));
    expect(message).toBe('That recording is gone.');
    expect(now().view).toEqual(server.view);
  });

  it('sends the order of the recordings, then reads the voice; Review sees nothing new', async () => {
    const takes = ['r2', 'r3'].map((id) => ({ id, source: 'microphone' as const, name: id, durationSeconds: 1 }));
    const { voice } = viewOf('scene-1');
    const withTakes = (recordings: StoryVoice['recordings']): VoiceView => ({ voice: { ...voice, recordings, recordingsMade: 3 }, transcripts: {} });
    const { server, now, api } = await show({ view: withTakes([...takes, ...voice.recordings]) });
    const before = now().settled;
    server.view = withTakes([takes[1], takes[0], ...voice.recordings]);
    api.calls.length = 0;
    await act(() => now().orderRecordings(['r3', 'r2']));
    expect(api.calls.map(({ method, body }) => [method, body])).toEqual([['PATCH', { order: ['r3', 'r2'] }], ['GET', undefined]]);
    expect(now().view).toEqual(server.view);
    expect(now().settled).toBe(before);
  });

  it('rejects with the sentence of the route when the order is refused', async () => {
    const { now, count } = await show({}, { [`PATCH ${VOICE}`]: () => jsonResponse({ error: 'Why.' }, 500) });
    let message = '';
    await act(() => now().orderRecordings(['r1']).catch((error: Error) => void (message = error.message)));
    expect(message).toBe('Why.');
    expect(count(`GET ${VOICE}`)).toBe(2);
  });

  it('reads nothing once the page was left', async () => {
    const { hook, now, count } = await show();
    const { refresh } = now();
    hook.unmount();
    await refresh();
    expect(count(`GET ${VOICE}`)).toBe(1);
  });
});

describe('after unmount', () => {
  it('asks for nothing and leaves no timer', async () => {
    const { hook, api } = await show({ run: runOf() });
    hook.unmount();
    const asked = api.calls.length;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(5 * VOICE_POLL_MS);
    expect(api.calls).toHaveLength(asked);
  });

  it('starts nothing when the page is left during the save', async () => {
    let save: () => void = () => undefined;
    const { hook, now, count } = await show({}, {}, { flush: () => new Promise((resolve) => (save = resolve)) });
    act(() => void now().generate(ASK));
    hook.unmount();
    save();
    await vi.advanceTimersByTimeAsync(VOICE_POLL_MS);
    expect(count(`POST ${RUN_PATH}`)).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('fetchJoinedSound', () => {
  const joined = { runs: [{ recordingId: 'r1', fromSeconds: 0, toSeconds: 1, startSeconds: 0 }], transcript: { words: [], durationSeconds: 1 } };

  it('asks for the runs and gives the sound', async () => {
    const { calls } = fakeApi({ [`POST ${VOICE}/joined`]: () => new Response(new Uint8Array([1, 2, 3])) });
    expect((await fetchJoinedSound(DOC_ID, joined)).size).toBe(3);
    expect(calls[0].body).toEqual({ runs: joined.runs, durationSeconds: 1 });
  });

  it('throws the sentence of the route', async () => {
    fakeApi({ [`POST ${VOICE}/joined`]: () => jsonResponse({ error: 'A recording of this sound is not there.' }, 404) });
    await expect(fetchJoinedSound(DOC_ID, joined)).rejects.toThrow('A recording of this sound is not there.');
  });
});
