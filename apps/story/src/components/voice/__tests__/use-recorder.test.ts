// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnpreparedRecordingError, type RecordedSound, type RecordingSession } from '../recording';
import { useRecorder } from '../use-recorder';

const recording = vi.hoisted(() => ({ openRecording: vi.fn(), prepareRecording: vi.fn() }));
vi.mock('../recording', async (original) => ({ ...(await original<typeof import('../recording')>()), ...recording }));

const SOUND: RecordedSound = { wav: new Blob(['sound']), durationSeconds: 2, isSilent: false, original: new Blob(['better']) };
const LIMIT = 900;

/** A promise that the test answers. */
function later<T>() {
  let answer: (value: T) => void = () => undefined;
  let refuse: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((resolve, reject) => {
    answer = resolve;
    refuse = reject;
  });
  return { promise, answer, refuse };
}

let elapsed: number;
let prepared: ReturnType<typeof later<RecordedSound>>;
let session: { [K in keyof RecordingSession]: ReturnType<typeof vi.fn> };
let onRecorded: ReturnType<typeof vi.fn<(sound: RecordedSound) => void>>;

const mount = () => renderHook(() => useRecorder(onRecorded, LIMIT));

async function mountRecording() {
  const view = mount();
  await act(() => view.result.current.start());
  expect(view.result.current.state.kind).toBe('recording');
  return view;
}

const settle = (run: () => void) =>
  act(async () => {
    run();
    await Promise.resolve();
  });

beforeEach(() => {
  vi.useFakeTimers();
  elapsed = 1;
  prepared = later();
  onRecorded = vi.fn<(sound: RecordedSound) => void>();
  session = { stop: vi.fn(() => prepared.promise), cancel: vi.fn(), level: vi.fn(() => 0.5), elapsedSeconds: vi.fn(() => elapsed) };
  recording.openRecording.mockReset();
  recording.openRecording.mockResolvedValue(session);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('leaving', () => {
  it('throws a running recording away on leaving', async () => {
    const view = await mountRecording();
    view.unmount();
    expect(session.cancel).toHaveBeenCalledTimes(1);
    expect(session.stop).not.toHaveBeenCalled();
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('cancels when the browser still asks', async () => {
    const asked = later<RecordingSession>();
    recording.openRecording.mockReturnValue(asked.promise);
    const view = mount();
    act(() => void view.result.current.start());
    expect(view.result.current.state.kind).toBe('asking');
    view.unmount();
    await settle(() => asked.answer(session as unknown as RecordingSession));
    expect(session.cancel).toHaveBeenCalledTimes(1);
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('throws a sound that is being prepared away', async () => {
    const view = await mountRecording();
    act(() => view.result.current.stop());
    view.unmount();
    await settle(() => prepared.answer(SOUND));
    expect(onRecorded).not.toHaveBeenCalled();
  });
});

describe('a recording that cannot be prepared', () => {
  const FILE = new Blob(['file'], { type: 'audio/webm' });
  const failed = async (fileMessage?: string) => {
    const view = renderHook(() => useRecorder(onRecorded, LIMIT, fileMessage));
    await act(() => view.result.current.start());
    act(() => view.result.current.stop());
    await settle(() => prepared.refuse(new UnpreparedRecordingError(FILE, new Error('x'))));
    return view;
  };

  it('says the same as before to a page that does not offer the file', async () => {
    const { result } = await failed();
    expect(result.current).toMatchObject({ state: { kind: 'idle' }, problem: 'The recording did not work. Press Record again.' });
  });

  it('keeps the file until a sound could be made of it', async () => {
    const { result } = await failed('Its file is kept.');
    expect(result.current).toMatchObject({ state: { kind: 'idle' }, problem: 'Its file is kept.', file: FILE });
    recording.prepareRecording.mockRejectedValueOnce(new UnpreparedRecordingError(FILE, new Error('x')));
    act(() => result.current.prepareFile());
    expect(result.current).toMatchObject({ state: { kind: 'converting' }, problem: null });
    await settle(() => undefined);
    expect(result.current).toMatchObject({ problem: 'Its file is kept.', file: FILE });
    recording.prepareRecording.mockResolvedValueOnce(SOUND);
    act(() => result.current.prepareFile());
    await settle(() => undefined);
    expect(recording.prepareRecording).toHaveBeenLastCalledWith(FILE, LIMIT);
    expect(onRecorded.mock.calls).toEqual([[SOUND]]);
    expect(result.current).toMatchObject({ state: { kind: 'idle' }, problem: null, file: null });
  });

  it('is gone when it is thrown away', async () => {
    const { result } = await failed();
    act(() => result.current.dropFile());
    expect(result.current).toMatchObject({ problem: null, file: null });
    act(() => result.current.prepareFile());
    expect(result.current.state.kind).toBe('idle');
  });
});

it('stops by itself at the limit it was given', async () => {
  const view = await mountRecording();
  expect(recording.openRecording).toHaveBeenCalledWith(expect.any(Function), LIMIT);
  elapsed = LIMIT - 1;
  act(() => vi.advanceTimersByTime(200));
  expect(session.stop).not.toHaveBeenCalled();
  elapsed = LIMIT;
  act(() => vi.advanceTimersByTime(200));
  expect(session.stop).toHaveBeenCalledTimes(1);
  await settle(() => prepared.answer(SOUND));
  expect(view.result.current.state.kind).toBe('idle');
  expect(onRecorded.mock.calls).toEqual([[SOUND]]);
});
