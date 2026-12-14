// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import { useSavedVoice } from '../use-saved-voice';

const api = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), saveVoiceLines: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn() }));
vi.mock('../voice-api', () => api);

const recordOf = (line: string): VoiceRecord => ({ service: 'test', lines: [line], transcript: { words: [], durationSeconds: 1 } });
const savedAs = (line: string, origin?: { source?: 'generated'; voice?: string }) => ({ hasSound: true, record: recordOf(line), ...(origin ? { origin } : {}) });

/** A promise that the test answers. */
function later<T>() {
  let answer: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}

const open = (name: string | null, isWanted = true) =>
  renderHook((props: { name: string | null; isWanted: boolean }) => useSavedVoice(props.name, props.isWanted), { initialProps: { name, isWanted } });

beforeEach(() => {
  let made = 0;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${(made += 1)}`, revokeObjectURL: () => undefined }));
  Object.values(api).forEach((fn) => fn.mockReset());
  api.fetchVoice.mockImplementation(async (name: string) => savedAs(name));
  api.fetchVoiceSound.mockImplementation(async (name: string) => new Blob([name]));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useSavedVoice', () => {
  it('loads when it is wanted, once per story', async () => {
    const { result, rerender } = open('a', false);
    expect(api.fetchVoice).not.toHaveBeenCalled();
    rerender({ name: 'a', isWanted: true });
    await waitFor(() => expect(result.current.sound).not.toBeNull());
    expect(result.current.record?.lines).toEqual(['a']);
    rerender({ name: 'a', isWanted: false });
    rerender({ name: 'a', isWanted: true });
    expect(api.fetchVoice).toHaveBeenCalledTimes(1);
  });

  it('shows nothing of the story before, from the first render on', async () => {
    const seen: (string | undefined)[] = [];
    const { result, rerender } = renderHook(
      ({ name }: { name: string }) => {
        const saved = useSavedVoice(name, true);
        seen.push(`${name}:${saved.record?.lines[0] ?? ''}`);
        return saved;
      },
      { initialProps: { name: 'a' } },
    );
    await waitFor(() => expect(result.current.record).not.toBeNull());
    rerender({ name: 'b' });
    await waitFor(() => expect(result.current.record?.lines).toEqual(['b']));
    expect(seen).not.toContain('b:a');
  });

  it('drops an answer that comes after another story was opened', async () => {
    const late = later<ReturnType<typeof savedAs>>();
    api.fetchVoice.mockImplementationOnce(() => late.promise);
    const { result, rerender } = open('a');
    rerender({ name: 'b', isWanted: true });
    await waitFor(() => expect(result.current.record?.lines).toEqual(['b']));
    await act(async () => late.answer(savedAs('a')));
    expect(result.current.record?.lines).toEqual(['b']);
  });

  it('drops the words of a transcription when another story is open by then', async () => {
    const late = later<VoiceRecord>();
    api.transcribeVoice.mockReturnValue(late.promise);
    const { result, rerender } = open('a');
    await waitFor(() => expect(result.current.hasSound).toBe(true));
    act(() => void result.current.transcribe(null));
    expect(result.current.busy).toBe(true);
    rerender({ name: 'b', isWanted: false });
    expect(result.current).toMatchObject({ busy: false, record: null, hasSound: false });
    await act(async () => late.answer(recordOf('new words of a')));
    expect(result.current.record).toBeNull();
    rerender({ name: 'a', isWanted: true });
    await waitFor(() => expect(result.current.record?.lines).toEqual(['a']));
  });

  it('saves the lines of now, and keeps the sound', async () => {
    api.saveVoiceLines.mockImplementation(async (_name: string, lines: string[]) => ({ ...recordOf('a'), lines }));
    const { result } = open('a');
    await waitFor(() => expect(result.current.sound).not.toBeNull());
    const before = result.current;
    await act(() => result.current.matchAgain(['new']));
    expect(api.saveVoiceLines).toHaveBeenCalledWith('a', ['new']);
    expect(result.current).toMatchObject({ record: { ...before.record, lines: ['new'] }, sound: before.sound, busy: false, problem: null });
  });

  it('keeps the record when the lines cannot be saved', async () => {
    api.saveVoiceLines.mockRejectedValue(new Error('No disk.'));
    const { result } = open('a');
    await waitFor(() => expect(result.current.record).not.toBeNull());
    await act(() => result.current.matchAgain(['new']));
    expect(result.current).toMatchObject({ record: recordOf('a'), busy: false, problem: 'No disk.' });
  });

  it('drops the answer of a match when another story is open by then', async () => {
    const late = later<VoiceRecord>();
    api.saveVoiceLines.mockReturnValue(late.promise);
    const { result, rerender } = open('a');
    await waitFor(() => expect(result.current.record).not.toBeNull());
    act(() => void result.current.matchAgain(['new']));
    rerender({ name: 'b', isWanted: true });
    await waitFor(() => expect(result.current.record?.lines).toEqual(['b']));
    await act(async () => late.answer(recordOf('new')));
    expect(result.current).toMatchObject({ record: recordOf('b'), busy: false, problem: null });
  });

  it('saves a new recording only after lines that are on their way into the old record', async () => {
    const late = later<VoiceRecord>();
    api.saveVoiceLines.mockReturnValue(late.promise);
    api.transcribeVoice.mockResolvedValue(recordOf('fresh'));
    const { result } = open('a');
    await waitFor(() => expect(result.current.record).not.toBeNull());
    act(() => void result.current.matchAgain(['new']));
    act(() => void result.current.transcribe({ wav: new Blob(['take']), lines: ['fresh'] }));
    await act(async () => undefined);
    expect(api.saveVoiceSound).not.toHaveBeenCalled();
    await act(async () => late.answer(recordOf('new')));
    await waitFor(() => expect(result.current.record).toEqual(recordOf('fresh')));
    expect(api.saveVoiceSound).toHaveBeenCalledTimes(1);
  });

  it('can try a failed load again', async () => {
    api.fetchVoice.mockRejectedValueOnce(new Error('Offline.'));
    const { result } = open('a');
    await waitFor(() => expect(result.current).toMatchObject({ isLoadFailed: true, isLoading: false, problem: 'Offline.' }));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.record).not.toBeNull());
    expect(result.current).toMatchObject({ isLoadFailed: false, problem: null });
  });

  it('loads the origin, and has {} when the answer has none', async () => {
    api.fetchVoice.mockImplementation(async (name: string) => savedAs(name, name === 'g' ? { source: 'generated', voice: 'Sulafat' } : undefined));
    const { result, rerender } = open('g');
    await waitFor(() => expect(result.current.sound).not.toBeNull());
    expect(result.current.origin).toEqual({ source: 'generated', voice: 'Sulafat' });
    rerender({ name: 'own', isWanted: true });
    await waitFor(() => expect(result.current.record?.lines).toEqual(['own']));
    expect(result.current.origin).toEqual({});
  });

  it('forgets the origin with a new take and after Delete', async () => {
    api.fetchVoice.mockResolvedValue({ ...savedAs('a', { source: 'generated', voice: 'Sulafat' }) });
    api.transcribeVoice.mockResolvedValue(recordOf('fresh'));
    const { result } = open('a');
    await waitFor(() => expect(result.current.origin.source).toBe('generated'));
    await act(() => result.current.transcribe({ wav: new Blob(['take']), lines: ['fresh'] }));
    expect(result.current.origin).toEqual({});
    api.fetchVoice.mockResolvedValue({ ...savedAs('b', { source: 'generated', voice: 'Sulafat' }) });
    const second = open('b');
    await waitFor(() => expect(second.result.current.origin.source).toBe('generated'));
    api.deleteVoice.mockResolvedValue(undefined);
    await act(() => second.result.current.remove());
    expect(second.result.current.origin).toEqual({});
  });

  it('loads the sound of a generated voice again with its times: the server may have cut it', async () => {
    api.fetchVoice.mockResolvedValue(savedAs('a', { source: 'generated', voice: 'Sulafat' }));
    const timed: VoiceRecord = { ...recordOf('a'), source: 'generated', voice: 'Sulafat', transcript: { words: [], durationSeconds: 0.5 } };
    api.transcribeVoice.mockResolvedValue(timed);
    const { result } = open('a');
    await waitFor(() => expect(result.current.sound).not.toBeNull());
    const before = result.current.sound;
    const cut = later<Blob>();
    api.fetchVoiceSound.mockReturnValue(cut.promise);
    act(() => void result.current.transcribe(null));
    await waitFor(() => expect(api.fetchVoiceSound).toHaveBeenCalledTimes(2));
    expect(result.current).toMatchObject({ record: recordOf('a'), sound: before, busy: true });
    await act(async () => cut.answer(new Blob(['cut'])));
    expect(result.current).toMatchObject({ record: timed, busy: false });
    expect(result.current.sound).not.toEqual(before);
  });

  it('offers to load again when the cut sound cannot be loaded', async () => {
    api.transcribeVoice.mockResolvedValue({ ...recordOf('a'), source: 'generated' });
    const { result } = open('a');
    await waitFor(() => expect(result.current.sound).not.toBeNull());
    api.fetchVoiceSound.mockRejectedValueOnce(new Error('Offline.'));
    await act(async () => void (await result.current.transcribe(null)));
    expect(result.current).toMatchObject({ isLoadFailed: true, hasSound: false, record: null, busy: false, problem: 'Offline.' });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.hasSound).toBe(true));
  });

  it('keeps the sound of an own recording that is transcribed', async () => {
    api.transcribeVoice.mockResolvedValue(recordOf('fresh'));
    const { result } = open('a');
    await waitFor(() => expect(result.current.sound).not.toBeNull());
    const { sound } = result.current;
    await act(async () => void (await result.current.transcribe(null)));
    expect(result.current).toMatchObject({ record: recordOf('fresh'), sound });
    expect(api.fetchVoiceSound).toHaveBeenCalledTimes(1);
  });
});
