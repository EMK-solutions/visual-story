// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { soundOfFile, type SavableSound } from '@/components/voice/file-sound';
import { UnpreparedRecordingError, type EndReason, type RecordedSound } from '@/components/voice/recording';
import { useRecordings } from '../use-recordings';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { voiceViewOf } from './voice-state';

const recorder = vi.hoisted(() => ({ openRecording: vi.fn(), prepareRecording: vi.fn() }));
vi.mock('@/components/voice/recording', async (original) => ({ ...(await original<typeof import('@/components/voice/recording')>()), ...recorder }));
vi.mock('@/components/voice/file-sound', () => ({ soundOfFile: vi.fn() }));

const RECORDINGS = `/api/storyboards/${DOC_ID}/voice/recordings`;
const VOICE = voiceViewOf({}).voice;
const takeOf = (type: string): RecordedSound => ({ wav: new Blob(['wav']), durationSeconds: 2, isSilent: false, original: new Blob(['better'], { type }) });
const WEBM = takeOf('audio/webm;codecs=opus');
const soundOf = (name: string): SavableSound => ({ wav: new Blob([name]), recording: { source: 'sound-file', name }, original: { blob: new Blob([name]), extension: 'mp3' } });
const rest = (): Promise<void> => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));

type RouteName = 'save' | 'words' | 'original' | 'delete';

function show() {
  const failing = new Set<RouteName>();
  /** Holds the answers of a route until the test lets the first one go. */
  const held: Partial<Record<RouteName, (() => void)[]>> = {};
  const log: string[] = [];
  const saved: unknown[] = [];
  const answer = async (route: RouteName, id: string, body: unknown): Promise<Response> => {
    log.push(`${route} ${id}`);
    await (held[route] && new Promise<void>((go) => held[route]?.push(go)));
    return failing.has(route) ? jsonResponse({ error: `No ${route}.` }, 500) : jsonResponse(body);
  };
  const routes = ['r1', 'r2'].flatMap((id) => [
    [`POST ${RECORDINGS}/${id}/transcribe`, () => answer('words', id, { transcript: { words: [], durationSeconds: 1 } })],
    [`PUT ${RECORDINGS}/${id}/original`, () => answer('original', id, { voice: VOICE })],
    [`DELETE ${RECORDINGS}/${id}`, () => answer('delete', id, { voice: VOICE })],
  ]);
  const api = fakeApi({
    ...Object.fromEntries(routes),
    [`POST ${RECORDINGS}`]: (init: RequestInit | undefined) => {
      saved.push(JSON.parse(String((init?.body as FormData).get('recording'))));
      return answer('save', String(saved.length), { recordingId: `r${saved.length}` });
    },
  });
  const refresh = vi.fn(async () => undefined);
  const hook = renderHook(() => useRecordings({ storyboardId: DOC_ID, refresh }));
  const now = () => hook.result.current;
  const puts = () => api.calls.filter(({ method }) => method === 'PUT');
  return { api, hook, now, failing, held, log, saved, refresh, puts };
}
type Page = ReturnType<typeof show>;

const letGo = async (page: Page, route: RouteName): Promise<void> => {
  page.held[route]?.shift()?.();
  await rest();
};
/** Records for these scenes and stops. */
const record = async ({ now }: Page, sceneIds: readonly string[] = ['scene-2'], sound = WEBM): Promise<void> => {
  recorder.openRecording.mockResolvedValue({ stop: async () => sound, cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
  act(() => now().record(sceneIds));
  await rest();
  act(() => now().recorder.stop());
  await rest();
};
const useTake = async ({ now }: Page): Promise<void> => {
  act(() => now().useTake());
  await rest();
};
/** Whether the browser would ask before the page is closed. */
const isAsked = (): boolean => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const unsaved = ({ now }: Page): boolean => {
  expect(isAsked()).toBe(now().hasUnsaved);
  return now().hasUnsaved;
};

beforeEach(() => {
  recorder.openRecording.mockReset();
  vi.mocked(soundOfFile).mockReset().mockImplementation(async (file) => soundOf(file.name));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a take', () => {
  it('waits with the scenes that were to be read, and then becomes a recording', async () => {
    const page = show();
    await record(page, ['scene-2', 'scene-3']);
    expect(page.now()).toMatchObject({ take: { sound: WEBM, sceneIds: ['scene-2', 'scene-3'] }, recordedScenes: ['scene-2', 'scene-3'] });
    expect(page.api.calls).toEqual([]);
    await useTake(page);
    expect(page.now().take).toBeNull();
    expect(page.saved).toEqual([{ source: 'microphone', name: 'Microphone' }]);
    expect(page.now().batch).toEqual({ sceneIds: ['scene-2', 'scene-3'], recordingIds: ['r1'] });
  });

  it.each([
    ['audio/webm;codecs=opus', 'webm'],
    ['audio/mp4', 'm4a'],
    ['audio/ogg; codecs=opus', 'ogg'],
    ['audio/unknown', null],
    ['', null],
  ])('keeps what the browser recorded: %s', async (type, extension) => {
    const page = show();
    await record(page, ['scene-1'], takeOf(type));
    await useTake(page);
    expect(page.puts().map(({ url }) => url)).toEqual(extension === null ? [] : [`${RECORDINGS}/r1/original?extension=${extension}`]);
  });

  it('is not replaced by a newer one while it waits', async () => {
    const page = show();
    await record(page);
    act(() => page.now().record(['scene-9']));
    await rest();
    expect(recorder.openRecording).toHaveBeenCalledOnce();
    expect(page.now().recordedScenes).toEqual(['scene-2']);
    act(() => {
      page.now().dropTake();
      page.now().record(['scene-9']);
    });
    await rest();
    expect(recorder.openRecording).toHaveBeenCalledTimes(2);
    expect(page.now()).toMatchObject({ take: null, recordedScenes: ['scene-9'], recorder: { state: { kind: 'recording' } } });
  });

  it('stays while there is a batch', async () => {
    const page = show();
    await record(page);
    act(() => page.now().chooseScenes('r1'));
    await useTake(page);
    expect(page.now().take).not.toBeNull();
    act(() => page.now().endBatch());
    await useTake(page);
    expect([page.now().take, page.saved.length]).toEqual([null, 1]);
  });

  it('that cannot be prepared leaves a message and nothing unsaved', async () => {
    const page = show();
    recorder.openRecording.mockResolvedValue({ stop: () => Promise.reject(new Error('no')), cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
    act(() => page.now().record(['scene-1']));
    await rest();
    act(() => page.now().recorder.stop());
    await rest();
    expect(page.now()).toMatchObject({ take: null, hasUnsaved: false, recorder: { problem: 'The recording did not work. Press Record again.' } });
  });
});

describe('a take that is recorded again', () => {
  const NEWER = takeOf('audio/ogg');
  const FILE = new Blob(['file'], { type: 'audio/webm' });
  const sessionOf = (stop: () => Promise<RecordedSound>) => ({ stop, cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
  /** With a take that waits; every state after that is unsaved. */
  const again = async (page: Page, open: () => Promise<unknown>) => {
    await record(page);
    recorder.openRecording.mockImplementation(open);
    act(() => page.now().recordAgain());
    expect([page.now().take?.sound, unsaved(page)]).toEqual([WEBM, true]);
    await rest();
    expect([page.now().take?.sound, unsaved(page)]).toEqual([WEBM, true]);
  };
  const stop = async (page: Page) => {
    act(() => page.now().recorder.stop());
    expect([page.now().take?.sound, unsaved(page)]).toEqual([WEBM, true]);
    await rest();
  };

  it('stays beside the new one', async () => {
    const page = show();
    await again(page, async () => sessionOf(async () => NEWER));
    await stop(page);
    expect(page.now()).toMatchObject({ take: { sound: NEWER, sceneIds: ['scene-2'] }, otherTake: 'earlier', takeNotice: null });
  });

  it('stays when the microphone does not work, or is not allowed after all', async () => {
    const page = show();
    await again(page, () => Promise.reject(Object.assign(new Error('x'), { name: 'NotReadableError' })));
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, recorder: { state: { kind: 'idle' }, problem: expect.stringMatching(/^The microphone is used/) } });
    recorder.openRecording.mockImplementation(() => new Promise(() => undefined));
    act(() => page.now().recordAgain());
    act(() => page.now().recorder.stop());
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, recorder: { state: { kind: 'idle' } }, hasUnsaved: true });
  });

  it('stays beside the file of a new one that cannot be prepared, and beside the new one when that works', async () => {
    const page = show();
    await again(page, async () => sessionOf(() => Promise.reject(new UnpreparedRecordingError(FILE, new Error('x')))));
    await stop(page);
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, unprepared: [FILE], hasUnsaved: true });
    recorder.prepareRecording.mockResolvedValue(NEWER);
    act(() => page.now().prepareAgain(FILE));
    await rest();
    expect(page.now()).toMatchObject({ take: { sound: NEWER, sceneIds: ['scene-2'] }, otherTake: 'earlier', unprepared: [] });
  });

  /** The first take and then this one, which ended by itself for `reason`. */
  const two = async (page: Page, sound = NEWER, reason?: EndReason) => {
    await again(page, async () => sessionOf(async () => sound));
    if (reason) act(() => recorder.openRecording.mock.lastCall?.[0](reason));
    await (reason ? rest() : stop(page));
  };
  const show2 = ({ now }: Page) => act(() => now().showOtherTake());

  it('is shown again, and the new one after that', async () => {
    const page = show();
    await two(page);
    show2(page);
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, otherTake: 'new' });
    show2(page);
    expect(page.now()).toMatchObject({ take: { sound: NEWER }, otherTake: 'earlier' });
  });

  it.each<[string, RecordedSound, EndReason | undefined, string]>([
    ['is almost silent', { ...NEWER, isSilent: true }, undefined, 'The new recording is almost silent, so the earlier one is shown first.'],
    ['lost its microphone', NEWER, 'disconnected', 'The microphone was disconnected, so the earlier recording is shown first.'],
    ['stopped by itself', NEWER, 'failed', 'The new recording stopped by itself, so the earlier one is shown first.'],
  ])('is shown first when the new one %s', async (_why, sound, reason, words) => {
    const page = show();
    await two(page, sound, reason);
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, otherTake: 'new', takeNotice: words, recorder: { problem: null } });
    show2(page);
    expect(page.now()).toMatchObject({ take: { sound }, otherTake: 'earlier', takeNotice: null });
  });

  it('does not hide a better one when it is silent itself', async () => {
    const page = show();
    await record(page, ['scene-2'], { ...WEBM, isSilent: true });
    recorder.openRecording.mockResolvedValue(sessionOf(async () => NEWER));
    act(() => page.now().recordAgain());
    await rest();
    act(() => recorder.openRecording.mock.lastCall?.[0]('disconnected'));
    await rest();
    expect(page.now()).toMatchObject({ take: { sound: NEWER }, otherTake: 'earlier', recorder: { problem: expect.stringMatching(/^The microphone was disconnected/) } });
  });

  it('goes when the other one is used', async () => {
    const page = show();
    await two(page);
    show2(page);
    await useTake(page);
    expect(page.now()).toMatchObject({ take: null, otherTake: null });
    expect(page.puts().map(({ init }) => init?.body)).toEqual([WEBM.original]);
    expect(page.saved).toHaveLength(1);
  });

  it('is shown when the new one is thrown away, and still unsaved', async () => {
    const page = show();
    await two(page);
    act(() => page.now().dropTake());
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, otherTake: null });
    expect(unsaved(page)).toBe(true);
    act(() => page.now().dropTake());
    expect([page.now().take, unsaved(page)]).toEqual([null, false]);
  });

  it('is one of two at most: a third is recorded only after one was thrown away', async () => {
    const page = show();
    await two(page);
    act(() => page.now().recordAgain());
    await rest();
    expect(recorder.openRecording).toHaveBeenCalledTimes(2);
    expect(page.now()).toMatchObject({ take: { sound: NEWER }, otherTake: 'earlier', recorder: { state: { kind: 'idle' } } });
    act(() => page.now().dropTake());
    act(() => page.now().recordAgain());
    await rest();
    expect(recorder.openRecording).toHaveBeenCalledTimes(3);
    expect(page.now()).toMatchObject({ take: { sound: WEBM }, recorder: { state: { kind: 'recording' } } });
  });

  it('is not dropped by a kept file that is tried again beside two', async () => {
    const page = show();
    await again(page, async () => sessionOf(() => Promise.reject(new UnpreparedRecordingError(FILE, new Error('x')))));
    await stop(page);
    recorder.openRecording.mockResolvedValue(sessionOf(async () => NEWER));
    act(() => page.now().recordAgain());
    await rest();
    await stop(page);
    const third = takeOf('audio/mp4');
    recorder.prepareRecording.mockClear().mockResolvedValue(third);
    act(() => page.now().prepareAgain(FILE));
    await rest();
    expect(recorder.prepareRecording).not.toHaveBeenCalled();
    expect(page.now()).toMatchObject({ take: { sound: NEWER }, otherTake: 'earlier', unprepared: [FILE] });
    act(() => page.now().dropTake());
    act(() => page.now().prepareAgain(FILE));
    await rest();
    expect(page.now()).toMatchObject({ take: { sound: third }, otherTake: 'earlier', unprepared: [] });
    show2(page);
    expect(page.now().take?.sound).toBe(WEBM);
  });

  it('is not recorded again when there is none', async () => {
    const page = show();
    act(() => page.now().recordAgain());
    await rest();
    expect(recorder.openRecording).not.toHaveBeenCalled();
  });
});

it('the file of a recording that cannot be prepared counts as unsaved until it is thrown away', async () => {
  const page = show();
  recorder.openRecording.mockResolvedValue({ stop: () => Promise.reject(new UnpreparedRecordingError(new Blob(['file']), new Error('x'))), cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
  act(() => page.now().record(['scene-1']));
  await rest();
  act(() => page.now().recorder.stop());
  await rest();
  expect(unsaved(page)).toBe(true);
  act(() => page.now().record(['scene-9']));
  expect(recorder.openRecording).toHaveBeenCalledOnce();
  act(() => page.now().dropUnprepared(page.now().unprepared[0]));
  expect(unsaved(page)).toBe(false);
});

it('a file that the author saved is not unsaved any more, blocks no recording, and still belongs to its scenes', async () => {
  const page = show();
  const file = new Blob(['file']);
  recorder.openRecording.mockResolvedValue({ stop: () => Promise.reject(new UnpreparedRecordingError(file, new Error('x'))), cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
  act(() => page.now().record(['scene-1']));
  await rest();
  act(() => page.now().recorder.stop());
  await rest();
  act(() => page.now().noteFileSaved(file));
  expect(unsaved(page)).toBe(false);
  expect(page.now().unprepared).toEqual([file]);
  await record(page, ['scene-9']);
  expect(page.now().take?.sceneIds).toEqual(['scene-9']);
  recorder.prepareRecording.mockRejectedValueOnce(new UnpreparedRecordingError(file, new Error('x')));
  act(() => page.now().prepareAgain(file));
  await rest();
  act(() => page.now().recordAgain());
  await rest();
  expect(page.now().recordedScenes).toEqual(['scene-9']);
  act(() => page.now().recorder.stop());
  await rest();
  act(() => page.now().dropTake());
  recorder.prepareRecording.mockResolvedValue(WEBM);
  act(() => page.now().prepareAgain(file));
  await rest();
  expect(page.now()).toMatchObject({ take: { sceneIds: ['scene-1'] }, hasUnsaved: true });
});

it('using a take drops the other choice for its scenes, but never one of other scenes', async () => {
  const page = show();
  const file = new Blob(['file']);
  recorder.openRecording.mockResolvedValue({ stop: () => Promise.reject(new UnpreparedRecordingError(file, new Error('x'))), cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
  act(() => page.now().record(['scene-1']));
  await rest();
  act(() => page.now().recorder.stop());
  await rest();
  act(() => page.now().noteFileSaved(file));
  await record(page, ['scene-9']);
  recorder.prepareRecording.mockResolvedValue(WEBM);
  act(() => page.now().prepareAgain(file));
  await rest();
  expect(page.now().take?.sceneIds).toEqual(['scene-1']);
  act(() => page.now().useTake());
  expect(page.now()).toMatchObject({ take: { sceneIds: ['scene-9'] }, otherTake: null, hasUnsaved: true });
});

describe('the original files', () => {
  const addTwo = async (page: Page): Promise<void> => {
    act(() => page.now().addFiles(['a.mp3', 'b.mp3'].map((name) => new File([name], name))));
    await rest();
  };

  it('go one after the other, and the voice is read after each', async () => {
    const page = show();
    page.held.original = [];
    await addTwo(page);
    expect(page.puts().map(({ path }) => path)).toEqual([`${RECORDINGS}/r1/original`]);
    expect(page.now().originals).toEqual({ r1: { status: 'sending' }, r2: { status: 'sending' } });
    page.refresh.mockClear();
    await letGo(page, 'original');
    expect(page.puts()).toHaveLength(2);
    expect(page.now().originals).toEqual({ r2: { status: 'sending' } });
    await letGo(page, 'original');
    expect(page.now().originals).toEqual({});
    expect(page.refresh).toHaveBeenCalledTimes(2);
  });

  it('say why one failed, and the same file is sent again', async () => {
    const page = show();
    page.failing.add('original');
    await record(page);
    await useTake(page);
    expect(page.now().originals).toEqual({ r1: { status: 'failed', message: 'No original.' } });
    expect(page.now()).toMatchObject({ items: [], batch: { recordingIds: ['r1'] }, hasUnsaved: false });
    page.failing.clear();
    act(() => page.now().retryOriginal('r1'));
    await rest();
    expect(page.now().originals).toEqual({});
    expect(page.puts().map(({ init }) => init?.body)).toEqual([WEBM.original, WEBM.original]);
    act(() => page.now().retryOriginal('r1'));
    expect(page.puts()).toHaveLength(2);
  });

  it('of a deleted recording is not sent', async () => {
    const page = show();
    page.held.original = [];
    await addTwo(page);
    await act(() => page.now().remove('r2'));
    await letGo(page, 'original');
    expect(page.puts()).toHaveLength(1);
    expect(page.now().originals).toEqual({});
  });
});

describe('what would be lost with the page', () => {
  it('the microphone and the take, until it is thrown away', async () => {
    const page = show();
    expect(unsaved(page)).toBe(false);
    let prepare: (sound: RecordedSound) => void = () => undefined;
    recorder.openRecording.mockResolvedValue({ stop: () => new Promise((resolve) => (prepare = resolve)), cancel: vi.fn(), level: () => 0, elapsedSeconds: () => 1 });
    act(() => page.now().record(['scene-1']));
    await rest();
    expect(unsaved(page)).toBe(true);
    act(() => page.now().recorder.stop());
    expect(page.now().recorder.state.kind).toBe('converting');
    expect(unsaved(page)).toBe(true);
    prepare(WEBM);
    await rest();
    expect(page.now().recorder.state.kind).toBe('idle');
    expect(unsaved(page)).toBe(true);
    act(() => page.now().dropTake());
    expect(unsaved(page)).toBe(false);
  });

  it('a sound until it is saved and its original is kept', async () => {
    const page = show();
    Object.assign(page.held, { save: [], words: [], original: [] });
    await record(page);
    await useTake(page);
    expect([page.now().items[0].stage, unsaved(page)]).toEqual(['saving', true]);
    await letGo(page, 'save');
    expect([page.now().items[0].stage, unsaved(page)]).toEqual(['finding-words', true]);
    await letGo(page, 'words');
    expect(unsaved(page)).toBe(true);
    await letGo(page, 'original');
    expect(unsaved(page)).toBe(false);
  });

  it('an original also while the words are looked for, not when it failed, nor words without one', async () => {
    const page = show();
    Object.assign(page.held, { words: [] });
    page.failing.add('words').add('original');
    act(() => page.now().addFiles([new File(['a'], 'a.mp3')]));
    await rest();
    expect([page.now().items[0].stage, unsaved(page)]).toEqual(['finding-words', true]);
    await letGo(page, 'words');
    expect(page.now().originals).toEqual({ r1: { status: 'failed', message: 'No original.' } });
    expect([page.now().items[0].stage, unsaved(page)]).toEqual(['failed', false]);
    act(() => page.now().retry(page.now().items[0].key));
    await rest();
    expect([page.now().items[0].stage, unsaved(page)]).toEqual(['finding-words', false]);
  });

  it('a sound whose saving failed, until it is hidden; not a file that cannot be read', async () => {
    const page = show();
    page.failing.add('save');
    await record(page);
    await useTake(page);
    expect(unsaved(page)).toBe(true);
    act(() => page.now().hide(page.now().items[0].key));
    expect(unsaved(page)).toBe(false);
    vi.mocked(soundOfFile).mockRejectedValue(new Error('No sound.'));
    act(() => page.now().addFiles([new File(['x'], 'x.mp3')]));
    expect(unsaved(page)).toBe(true);
    await rest();
    expect([page.now().items[0].stage, unsaved(page)]).toEqual(['failed', false]);
  });
});

describe('deleting', () => {
  it('sends one request, reads once and takes the line of the recording away', async () => {
    const page = show();
    page.failing.add('words');
    await record(page);
    await useTake(page);
    expect(page.now().items).toHaveLength(1);
    page.refresh.mockClear();
    await act(() => page.now().remove('r1'));
    expect(page.log.filter((line) => line.startsWith('delete'))).toEqual(['delete r1']);
    expect(page.refresh).toHaveBeenCalledOnce();
    expect(page.now()).toMatchObject({ items: [], message: null });
  });

  it('says why it failed, until the next try', async () => {
    const page = show();
    page.failing.add('delete');
    await act(() => page.now().remove('r1'));
    expect(page.now().message).toBe('No delete.');
    expect(page.refresh).toHaveBeenCalledOnce();
    page.failing.clear();
    await act(() => page.now().remove('r1'));
    expect(page.now().message).toBeNull();
  });
});

it('sends nothing more after the page was left, and asks no more', async () => {
  const page = show();
  page.held.original = [];
  act(() => page.now().addFiles(['a.mp3', 'b.mp3'].map((name) => new File([name], name))));
  await rest();
  page.hook.unmount();
  await letGo(page, 'original');
  expect(page.puts()).toHaveLength(1);
  expect(isAsked()).toBe(false);
});
