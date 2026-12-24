// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordedSound, RecordingSession } from '../recording';
import { useRecorder, type RecorderOptions } from '../use-recorder';

const recording = vi.hoisted(() => ({ openRecording: vi.fn() }));
vi.mock('../recording', async (original) => ({ ...(await original<typeof import('../recording')>()), ...recording }));

const SOUND: RecordedSound = { wav: new Blob(['sound']), durationSeconds: 2, isSilent: false, original: new Blob(['better']) };
const LIMIT = 900;
const KEEPS: RecorderOptions = { keepsOnLeave: true };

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

const mount = (options?: RecorderOptions) => renderHook(() => useRecorder(onRecorded, LIMIT, options));

async function mountRecording(options?: RecorderOptions) {
  const view = mount(options);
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

describe('useRecorder with keepsOnLeave', () => {
  it('ends a running recording on leaving and hands the sound on once', async () => {
    const view = await mountRecording(KEEPS);
    view.unmount();
    expect(session.stop).toHaveBeenCalledTimes(1);
    expect(session.cancel).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    await settle(() => prepared.answer(SOUND));
    expect(onRecorded.mock.calls).toEqual([[SOUND]]);
  });

  it('hands a sound that is being prepared on once', async () => {
    const view = await mountRecording(KEEPS);
    act(() => view.result.current.stop());
    expect(view.result.current.state.kind).toBe('converting');
    view.unmount();
    await settle(() => prepared.answer(SOUND));
    expect(session.stop).toHaveBeenCalledTimes(1);
    expect(onRecorded.mock.calls).toEqual([[SOUND]]);
  });

  it('hands nothing on when the recording cannot be prepared', async () => {
    const view = await mountRecording(KEEPS);
    view.unmount();
    await settle(() => prepared.refuse(new Error('no sound')));
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('cancels when the browser still asks', async () => {
    const asked = later<RecordingSession>();
    recording.openRecording.mockReturnValue(asked.promise);
    const view = mount(KEEPS);
    act(() => void view.result.current.start());
    expect(view.result.current.state.kind).toBe('asking');
    view.unmount();
    await settle(() => asked.answer(session as unknown as RecordingSession));
    expect(session.cancel).toHaveBeenCalledTimes(1);
    expect(session.stop).not.toHaveBeenCalled();
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('hands a sound on once when it was stopped before leaving', async () => {
    const view = await mountRecording(KEEPS);
    act(() => view.result.current.stop());
    await settle(() => prepared.answer(SOUND));
    expect(view.result.current.state.kind).toBe('idle');
    view.unmount();
    expect(onRecorded).toHaveBeenCalledTimes(1);
  });
});

describe('useRecorder without it', () => {
  it('throws a running recording away on leaving', async () => {
    const view = await mountRecording();
    view.unmount();
    expect(session.cancel).toHaveBeenCalledTimes(1);
    expect(session.stop).not.toHaveBeenCalled();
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
