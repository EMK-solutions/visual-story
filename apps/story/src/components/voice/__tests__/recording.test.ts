import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readVoiceWav } from '@/lib/wav';
import { levelOf, microphoneMessage, openRecording, toVoiceSound, UnpreparedRecordingError } from '../recording';

class FakeTrack {
  stopped = 0;
  private listeners = new Set<() => void>();
  addEventListener(_type: string, handler: () => void) {
    this.listeners.add(handler);
  }
  removeEventListener(_type: string, handler: () => void) {
    this.listeners.delete(handler);
  }
  stop() {
    this.stopped += 1;
  }
  end() {
    this.listeners.forEach((handler) => handler());
  }
}

let tracks: FakeTrack[];
let recorders: FakeRecorder[];
let constraints: unknown;
let closed: number;
let decoded: { channels: Float32Array[] };
let canCreateRecorder: boolean;

class FakeRecorder {
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    if (!canCreateRecorder) throw new Error('no recorder');
    recorders.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['abc']) });
    this.onstop?.();
  }
}

class FakeAudioContext {
  createAnalyser() {
    return { fftSize: 0, getFloatTimeDomainData: (block: Float32Array) => block.fill(0.5) };
  }
  createMediaStreamSource() {
    return { connect: () => undefined };
  }
  close() {
    closed += 1;
    return Promise.resolve();
  }
}

class FakeOfflineContext {
  decodeAudioData() {
    const { channels } = decoded;
    return Promise.resolve({
      numberOfChannels: channels.length,
      length: channels[0].length,
      sampleRate: 16000,
      getChannelData: (index: number) => channels[index],
    });
  }
}

function tone(seconds: number, value: number): Float32Array {
  return new Float32Array(Math.round(seconds * 16000)).fill(value);
}

beforeEach(() => {
  tracks = [new FakeTrack()];
  recorders = [];
  constraints = undefined;
  closed = 0;
  canCreateRecorder = true;
  decoded = { channels: [tone(1, 0.3)] };
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: (asked: unknown) => {
        constraints = asked;
        return Promise.resolve({ getTracks: () => tracks });
      },
    },
  });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('OfflineAudioContext', FakeOfflineContext);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('openRecording', () => {
  it('asks for one channel with the three sound settings off', async () => {
    const session = await openRecording(() => undefined);
    expect(constraints).toEqual({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    session.cancel();
  });

  it('gives a WAV that the reader accepts and stops every track', async () => {
    tracks = [new FakeTrack(), new FakeTrack()];
    const session = await openRecording(() => undefined);
    const sound = await session.stop();
    const read = readVoiceWav(new Uint8Array(await sound.wav.arrayBuffer()));
    expect(read.ok).toBe(true);
    expect(sound.durationSeconds).toBeCloseTo(1, 3);
    expect(sound.isSilent).toBe(false);
    expect(tracks.map((track) => track.stopped)).toEqual([1, 1]);
    expect(closed).toBe(1);
  });

  it('keeps what the browser recorded beside the WAV', async () => {
    const session = await openRecording(() => undefined);
    const { original, wav } = await session.stop();
    expect(original?.type).toBe('audio/webm');
    expect(await original?.text()).toBe('abc');
    expect(wav.type).toBe('audio/wav');
  });

  it('gives the same result for a second stop', async () => {
    const session = await openRecording(() => undefined);
    const first = session.stop();
    expect(session.stop()).toBe(first);
    await first;
    expect(tracks[0].stopped).toBe(1);
  });

  it('cancel stops every track and keeps nothing', async () => {
    const session = await openRecording(() => undefined);
    session.cancel();
    expect(tracks[0].stopped).toBe(1);
    expect(closed).toBe(1);
    await expect(session.stop()).rejects.toThrow();
    expect(tracks[0].stopped).toBe(1);
  });

  it('stops the tracks when the recorder cannot be created', async () => {
    canCreateRecorder = false;
    await expect(openRecording(() => undefined)).rejects.toThrow();
    expect(tracks[0].stopped).toBe(1);
  });

  it('refuses a browser without a microphone API, before asking', async () => {
    vi.stubGlobal('navigator', {});
    await expect(openRecording(() => undefined)).rejects.toMatchObject({ name: 'UnsupportedError' });
  });

  it('calls onEnded when the track ends, not after our own release', async () => {
    const onEnded = vi.fn();
    const session = await openRecording(onEnded);
    tracks[0].end();
    expect(onEnded).toHaveBeenCalledTimes(1);
    session.cancel();
    tracks[0].end();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it('releases the microphone and says so when the recorder fails and hands nothing over', async () => {
    vi.useFakeTimers();
    const onEnded = vi.fn();
    const session = await openRecording(onEnded);
    recorders[0].state = 'inactive';
    recorders[0].onerror?.();
    expect(onEnded).toHaveBeenCalledWith('failed');
    expect(tracks[0].stopped).toBe(1);
    expect(closed).toBe(1);
    const stopped = expect(session.stop()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(1_000);
    await stopped;
  });

  it.each([
    ['as the standard says', true],
    ['without a stop', false],
  ])('keeps what the browser hands over after an error, %s', async (_way, hasStop) => {
    vi.useFakeTimers();
    const session = await openRecording(() => undefined);
    const [recorder] = recorders;
    recorder.state = 'inactive';
    recorder.ondataavailable?.({ data: new Blob(['so ']) });
    recorder.onerror?.();
    const stopped = session.stop();
    recorder.ondataavailable?.({ data: new Blob(['far']) });
    if (hasStop) recorder.onstop?.();
    else await vi.advanceTimersByTimeAsync(1_000);
    expect(await (await stopped).original?.text()).toBe('so far');
  });

  it('keeps the sound also when the error comes while it is stopped', async () => {
    const session = await openRecording(() => undefined);
    const [recorder] = recorders;
    recorder.stop = () => {
      recorder.onerror?.();
      recorder.ondataavailable?.({ data: new Blob(['abc']) });
      recorder.onstop?.();
    };
    expect(await (await session.stop()).original?.text()).toBe('abc');
  });

  it('reads a level between 0 and 1', async () => {
    const session = await openRecording(() => undefined);
    const level = session.level();
    expect(level).toBeGreaterThan(0);
    expect(level).toBeLessThanOrEqual(1);
    session.cancel();
    expect(session.level()).toBe(0);
  });
});

describe('a recording of which no sound can be made', () => {
  it('comes back as the browser gave it, with the reason', async () => {
    const reason = new Error('Unable to decode');
    vi.spyOn(FakeOfflineContext.prototype, 'decodeAudioData').mockRejectedValueOnce(reason);
    const session = await openRecording(() => undefined);
    const error: unknown = await session.stop().catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(UnpreparedRecordingError);
    const { file, cause } = error as UnpreparedRecordingError;
    expect([await file.text(), file.type, cause]).toEqual(['abc', 'audio/webm', reason]);
    expect(tracks.map(({ stopped }) => stopped)).toEqual([1]);
  });
});

describe('toVoiceSound', () => {
  it('gives back the recording it was given as the original', async () => {
    const recording = new Blob(['x'], { type: 'audio/mp4' });
    expect((await toVoiceSound(recording)).original).toBe(recording);
  });

  it('averages two channels into one', async () => {
    decoded = { channels: [tone(1, 0.5), tone(1, -0.5)] };
    const sound = await toVoiceSound(new Blob(['x']));
    expect(sound.isSilent).toBe(true);
    const read = readVoiceWav(new Uint8Array(await sound.wav.arrayBuffer()));
    expect(read.ok && Math.max(...read.sound.samples.slice(0, 100).map(Math.abs))).toBe(0);
  });

  it('cuts a sound of 301 seconds to 300', async () => {
    decoded = { channels: [tone(301, 0.2)] };
    const sound = await toVoiceSound(new Blob(['x']));
    expect(sound.durationSeconds).toBe(300);
    expect(readVoiceWav(new Uint8Array(await sound.wav.arrayBuffer())).ok).toBe(true);
  });

  it('cuts to the largest length that is given', async () => {
    decoded = { channels: [tone(3, 0.2)] };
    const sound = await toVoiceSound(new Blob(['x']), 2);
    expect(sound.durationSeconds).toBe(2);
    const read = readVoiceWav(new Uint8Array(await sound.wav.arrayBuffer()));
    expect(read.ok && read.sound.samples.length).toBe(2 * 16_000);
  });

  it('marks an almost silent sound', async () => {
    decoded = { channels: [tone(1, 0.001)] };
    expect((await toVoiceSound(new Blob(['x']))).isSilent).toBe(true);
  });
});

describe('levelOf', () => {
  it('is 0 for silence and for no samples', () => {
    expect(levelOf(new Float32Array(100))).toBe(0);
    expect(levelOf(new Float32Array(0))).toBe(0);
  });

  it('is close to 1 for a full tone and never outside 0 to 1', () => {
    const full = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 5));
    expect(levelOf(full)).toBeGreaterThan(0.9);
    expect(levelOf(new Float32Array(10).fill(50))).toBe(1);
    expect(levelOf(new Float32Array(10).fill(1e-9))).toBe(0);
  });
});

describe('microphoneMessage', () => {
  const named = (name: string) => Object.assign(new Error('x'), { name });

  it('has words for each case', () => {
    const message = (name: string) => microphoneMessage(named(name));
    expect(message('NotAllowedError')).toContain('may not use the microphone');
    expect(message('SecurityError')).toBe(message('NotAllowedError'));
    expect(message('NotFoundError')).toContain('No microphone was found');
    expect(message('OverconstrainedError')).toBe(message('NotFoundError'));
    expect(message('NotReadableError')).toContain('used by another program');
    expect(message('UnsupportedError')).toBe("This browser can't record here. Open this page at http://localhost in Chrome or Edge.");
    expect(message('Whatever')).toBe('The recording did not work. Press Record again.');
  });

  it('copes with a value that is not an error', () => {
    for (const value of [null, undefined, 'x', 3]) {
      expect(microphoneMessage(value)).toBe('The recording did not work. Press Record again.');
    }
  });
});
