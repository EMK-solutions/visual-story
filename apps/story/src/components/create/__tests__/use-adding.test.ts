// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { soundOfFile, type SavableSound } from '@/components/voice/file-sound';
import { FILES_AT_ONCE } from '../adding';
import { useAdding } from '../use-adding';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';

vi.mock('@/components/voice/file-sound', () => ({ soundOfFile: vi.fn() }));

const RECORDINGS = `/api/storyboards/${DOC_ID}/voice/recordings`;
const TRANSCRIPT = { words: [], durationSeconds: 1 };

const fileOf = (name: string): File => new File([name], name);
const soundOf = (name: string): SavableSound => ({ wav: new Blob([name]), recording: { source: 'sound-file', name }, original: { blob: fileOf(name), extension: 'mp3' } });
const TAKE: SavableSound = { wav: new Blob(['take']), recording: { source: 'microphone', name: 'Microphone' }, original: null };
const rest = (): Promise<void> => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));

/** Something under way that the test ends, by its name, in the order it began. */
function openEnds<T>() {
  const begun: string[] = [];
  const ends = new Map<string, { resolve: (value: T) => void; reject: (error: Error) => void }>();
  return {
    begun,
    begin: (name: string) =>
      new Promise<T>((resolve, reject) => {
        begun.push(name);
        ends.set(name, { resolve, reject });
      }),
    end: async (name: string, value: T): Promise<void> => {
      ends.get(name)?.resolve(value);
      await rest();
    },
  };
}

function show() {
  const log: string[] = [];
  /** Fails the next calls of a route: 'save' or 'words'. */
  const failing = new Set<string>();
  const saves: string[] = [];
  const waits: { save?: (name: string) => Promise<unknown>; words?: (id: string) => Promise<unknown> } = {};
  let made = 0;
  const words = (id: string) => async () => {
    log.push(`words ${id}`);
    await waits.words?.(id);
    return failing.has('words') ? jsonResponse({ error: 'No key.' }, 503) : jsonResponse({ transcript: TRANSCRIPT });
  };
  const api = fakeApi({
    [`POST ${RECORDINGS}`]: async (init) => {
      const { name } = JSON.parse(String((init?.body as FormData).get('recording'))) as { name: string };
      log.push(`save ${name}`);
      saves.push(name);
      await waits.save?.(name);
      return failing.has('save') ? jsonResponse({ error: 'Disk full.' }, 500) : jsonResponse({ recordingId: `r${(made += 1)}` }, 201);
    },
    ...Object.fromEntries(['r1', 'r2', 'r3', 'r4', 'r5'].map((id) => [`POST ${RECORDINGS}/${id}/transcribe`, words(id)])),
  });
  const refresh = vi.fn(async () => void log.push('refresh'));
  const onSaved = vi.fn(() => void log.push('originals'));
  const hook = renderHook(() => useAdding({ storyboardId: DOC_ID, refresh, onSaved }));
  const now = () => hook.result.current;
  const stages = () => now().items.map(({ name, stage }) => `${name} ${stage}`);
  return { api, hook, now, stages, log, failing, saves, waits, refresh, onSaved };
}

beforeEach(() => {
  vi.mocked(soundOfFile).mockReset().mockImplementation(async (file) => soundOf(file.name));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('adding files', () => {
  it('reads one at a time and saves in the order chosen, then has the voice read once', async () => {
    const page = show();
    const reading = openEnds<SavableSound>();
    vi.mocked(soundOfFile).mockImplementation((file) => reading.begin(file.name));
    act(() => page.now().addFiles(['a', 'b', 'c'].map(fileOf)));
    await rest();
    expect(page.now().batch).toEqual({ sceneIds: null, recordingIds: null });
    expect(page.stages()).toEqual(['a reading', 'b waiting', 'c waiting']);
    act(() => vi.mocked(soundOfFile).mock.calls[0][1](0.404));
    expect(page.now().items[0].progress).toBe(0.4);
    expect(reading.begun).toEqual(['a']);
    await reading.end('a', soundOf('a'));
    expect(reading.begun).toEqual(['a', 'b']);
    await reading.end('b', soundOf('b'));
    expect(page.refresh).not.toHaveBeenCalled();
    await reading.end('c', soundOf('c'));
    expect(page.saves).toEqual(['a', 'b', 'c']);
    expect(page.now()).toMatchObject({ items: [], batch: { sceneIds: null, recordingIds: ['r1', 'r2', 'r3'] } });
    expect(page.log.slice(-2)).toEqual(['refresh', 'originals']);
    expect(page.refresh).toHaveBeenCalledOnce();
    expect(page.onSaved).toHaveBeenCalledExactlyOnceWith(['a', 'b', 'c'].map((name, index) => ({ recordingId: `r${index + 1}`, original: { blob: expect.any(File), extension: 'mp3' } })));
  });

  it('looks for the words of three recordings at a time, and keeps the order whichever is first', async () => {
    const page = show();
    const finding = openEnds<void>();
    page.waits.words = finding.begin;
    act(() => page.now().addFiles(['a', 'b', 'c', 'd'].map(fileOf)));
    await rest();
    expect(finding.begun).toEqual(['r1', 'r2', 'r3']);
    expect(page.stages()).toEqual(['a finding-words', 'b finding-words', 'c finding-words', 'd waiting']);
    await finding.end('r3', undefined);
    expect(page.stages()).toEqual(['a finding-words', 'b finding-words', 'c done', 'd finding-words']);
    for (const id of ['r4', 'r2', 'r1']) await finding.end(id, undefined);
    expect(page.now().batch?.recordingIds).toEqual(['r1', 'r2', 'r3', 'r4']);
  });

  it('goes on after a file that cannot be read, which stays without another try', async () => {
    const page = show();
    vi.mocked(soundOfFile).mockImplementation(async (file) => {
      if (file.name === 'b') throw new Error('There is no sound in this file.');
      return soundOf(file.name);
    });
    act(() => page.now().addFiles(['a', 'b', 'c'].map(fileOf)));
    await rest();
    expect(page.now().items).toEqual([expect.objectContaining({ name: 'b', stage: 'failed', message: 'There is no sound in this file.', canRetry: false, recordingId: null })]);
    expect(page.now().batch?.recordingIds).toEqual(['r1', 'r2']);
    const [{ key }] = page.now().items;
    act(() => page.now().endBatch());
    act(() => page.now().retry(key));
    expect(page.now().batch).toBeNull();
    act(() => page.now().hide(key));
    expect(page.now().items).toEqual([]);
  });

  it('asks nothing when all fail', async () => {
    const page = show();
    page.failing.add('save');
    act(() => page.now().addFiles(['a', 'b'].map(fileOf)));
    await rest();
    expect(page.stages()).toEqual(['a failed', 'b failed']);
    expect(page.now().batch).toBeNull();
    expect(page.refresh).toHaveBeenCalledOnce();
    expect(page.onSaved).not.toHaveBeenCalled();
  });

  it('takes none of too many, and does nothing without files', async () => {
    const page = show();
    act(() => page.now().addFiles([]));
    expect(page.now().items).toEqual([]);
    act(() => page.now().addFiles(Array.from({ length: FILES_AT_ONCE + 1 }, (_, index) => fileOf(`f${index}`))));
    await rest();
    expect(page.now().items).toEqual([expect.objectContaining({ name: 'Files', stage: 'failed', message: 'Add at most 20 files at a time.', canRetry: false })]);
    expect(page.now().batch).toBeNull();
    expect([soundOfFile, page.api.fetch, page.refresh].map((called) => vi.mocked(called).mock.calls.length)).toEqual([0, 0, 0]);
  });
});

describe('another try', () => {
  it('saves again without reading the file again', async () => {
    const page = show();
    page.failing.add('save');
    act(() => page.now().addFiles([fileOf('a')]));
    await rest();
    expect(page.now().items[0]).toMatchObject({ stage: 'failed', message: 'Disk full.', canRetry: true, recordingId: null });
    page.failing.clear();
    act(() => page.now().retry(page.now().items[0].key));
    expect(page.now().items[0]).toMatchObject({ message: null, canRetry: false });
    await rest();
    expect(page.now()).toMatchObject({ items: [], batch: { sceneIds: null, recordingIds: ['r1'] } });
    expect(soundOfFile).toHaveBeenCalledOnce();
    expect(page.onSaved).toHaveBeenCalledOnce();
  });

  it.each([
    ['Try again', (page: ReturnType<typeof show>) => page.now().retry(page.now().items[0].key)],
    ['Find the words', (page: ReturnType<typeof show>) => page.now().findWords({ id: 'r1', name: 'Microphone' })],
  ])('looks only for the words, and keeps the scenes: %s', async (_name, again) => {
    const page = show();
    page.failing.add('words');
    act(() => page.now().addSound({ ...TAKE, original: { blob: fileOf('take'), extension: 'webm' } }, ['scene-2']));
    await rest();
    expect(page.now().items).toEqual([expect.objectContaining({ stage: 'failed', message: 'No key.', canRetry: true, recordingId: 'r1' })]);
    expect(page.now().batch).toBeNull();
    expect(page.onSaved).toHaveBeenCalledOnce();
    page.failing.clear();
    act(() => again(page));
    await rest();
    expect(page.now()).toMatchObject({ items: [], batch: { sceneIds: ['scene-2'], recordingIds: ['r1'] } });
    expect(page.log.filter((line) => /^(save|words)/.test(line))).toEqual(['save Microphone', 'words r1', 'words r1']);
    expect(page.onSaved).toHaveBeenCalledOnce();
  });
});

describe('other ways to the question', () => {
  it('saves a take and asks with its scenes', async () => {
    const page = show();
    act(() => page.now().addSound(TAKE, ['scene-1', 'scene-2']));
    expect(page.now().items[0]).toMatchObject({ name: 'Microphone', sceneIds: ['scene-1', 'scene-2'] });
    await rest();
    expect(page.now().batch).toEqual({ sceneIds: ['scene-1', 'scene-2'], recordingIds: ['r1'] });
    expect(soundOfFile).not.toHaveBeenCalled();
    expect(page.onSaved).not.toHaveBeenCalled();
  });

  it('looks for the words of a recording that is there', async () => {
    const page = show();
    act(() => page.now().findWords({ id: 'r4', name: 'intro.mp4' }));
    expect(page.now().items[0].name).toBe('intro.mp4');
    await rest();
    expect(page.log).toEqual(['words r4', 'refresh']);
    expect(page.now().batch).toEqual({ sceneIds: null, recordingIds: ['r4'] });
  });

  it('asks again about a recording without sending anything', async () => {
    const page = show();
    act(() => page.now().chooseScenes('r2'));
    await rest();
    expect(page.now().batch).toEqual({ sceneIds: null, recordingIds: ['r2'] });
    expect([...page.log, ...page.api.calls]).toEqual([]);
  });

  it('ends the batch also when the voice cannot be read', async () => {
    const page = show();
    page.refresh.mockRejectedValueOnce(new Error('gone'));
    act(() => page.now().findWords({ id: 'r4', name: 'intro.mp4' }));
    await rest();
    expect(page.now().batch?.recordingIds).toEqual(['r4']);
  });
});

describe('one batch at a time', () => {
  it('starts nothing while there is a batch, under way or with its question', async () => {
    const page = show();
    page.failing.add('words');
    act(() => page.now().findWords({ id: 'r5', name: 'old' }));
    await rest();
    const [{ key }] = page.now().items;
    const saving = openEnds<void>();
    page.waits.save = saving.begin;
    page.failing.clear();
    const startAll = async (): Promise<void> => {
      act(() => {
        page.now().addFiles([fileOf('b')]);
        page.now().addSound(TAKE, []);
        page.now().findWords({ id: 'r4', name: 'x' });
        page.now().chooseScenes('r4');
        page.now().retry(key);
      });
      await rest();
    };
    // Two in one go: only the first counts.
    act(() => {
      page.now().addSound(TAKE, ['scene-1']);
      page.now().addFiles([fileOf('a')]);
    });
    await rest();
    await startAll();
    act(() => page.now().endBatch());
    expect(page.now().batch).toEqual({ sceneIds: ['scene-1'], recordingIds: null });
    expect(page.stages()).toEqual(['old failed', 'Microphone saving']);
    await saving.end('Microphone', undefined);
    await startAll();
    expect(page.now().batch).toEqual({ sceneIds: ['scene-1'], recordingIds: ['r1'] });
    expect(page.saves).toEqual(['Microphone']);
    act(() => page.now().endBatch());
    expect(page.now().batch).toBeNull();
    act(() => page.now().retry(key));
    await rest();
    expect(page.now().batch).toEqual({ sceneIds: null, recordingIds: ['r5'] });
  });

  it('hides only what has failed', async () => {
    const page = show();
    const saving = openEnds<void>();
    page.waits.save = saving.begin;
    act(() => page.now().addSound(TAKE, []));
    await rest();
    act(() => page.now().hide(page.now().items[0].key));
    expect(page.stages()).toEqual(['Microphone saving']);
  });
});

it('starts nothing more after the page was left', async () => {
  const page = show();
  const saving = openEnds<void>();
  page.waits.save = saving.begin;
  act(() => page.now().addFiles(['a', 'b'].map(fileOf)));
  await rest();
  page.hook.unmount();
  await saving.end('a', undefined);
  expect(page.log).toEqual(['save a']);
  expect(soundOfFile).toHaveBeenCalledOnce();
});
