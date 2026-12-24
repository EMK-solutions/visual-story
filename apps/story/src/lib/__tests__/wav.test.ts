import { describe, expect, it } from 'vitest';
import {
  encodeSamples,
  encodeWav,
  isAlmostSilent,
  MAX_RECORDING_SECONDS,
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  readVoiceWav,
  readWav,
  SILENT_PEAK,
  VOICE_SAMPLE_RATE,
} from '../wav';

function reasonOf(bytes: Uint8Array): string | null {
  const result = readVoiceWav(bytes);
  return result.ok ? null : result.reason;
}

function tone(count: number): Float32Array {
  return Float32Array.from({ length: count }, (_, i) => Math.sin(i / 10) * 0.5);
}

/** A WAV with chosen fields, for the cases the encoder cannot make. */
function wav(options: { channels?: number; bits?: number; rate?: number; samples?: number; dataSize?: number; before?: Uint8Array; cutAfterFmt?: boolean }): Uint8Array {
  const { channels = 1, bits = 16, rate = VOICE_SAMPLE_RATE, samples = 100 } = options;
  const dataBytes = samples * 2;
  const before = options.before ?? new Uint8Array(0);
  const out = new Uint8Array(12 + 8 + 16 + before.length + 8 + (options.cutAfterFmt ? 0 : dataBytes));
  const view = new DataView(out.buffer);
  const text = (offset: number, value: string): void => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint16(34, bits, true);
  out.set(before, 36);
  const dataAt = 36 + before.length;
  if (options.cutAfterFmt) return out.slice(0, 20);
  text(dataAt, 'data');
  view.setUint32(dataAt + 4, options.dataSize ?? dataBytes, true);
  for (let i = 0; i < samples; i += 1) view.setInt16(dataAt + 8 + i * 2, i - 50, true);
  return out;
}

describe('encodeWav and readVoiceWav', () => {
  it('writes then reads the same samples and length', () => {
    const input = tone(1600);
    const result = readVoiceWav(new Uint8Array(encodeWav(input)));
    if (!result.ok) throw new Error(result.reason);
    expect(result.sound.durationSeconds).toBeCloseTo(0.1, 6);
    result.sound.samples.forEach((value, i) => expect(Math.abs(value / 32768 - (input[i] ?? 0))).toBeLessThanOrEqual(1 / 32768 + 1e-9));
  });

  it('keeps samples exactly as they are', () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768, 12345]);
    const result = readVoiceWav(new Uint8Array(encodeSamples(samples)));
    expect(result.ok && result.sound.samples).toEqual(samples);
  });

  it('clips values above 1', () => {
    const result = readVoiceWav(new Uint8Array(encodeWav(Float32Array.from([2, -2, 0]))));
    if (!result.ok) throw new Error(result.reason);
    expect([...result.sound.samples]).toEqual([32767, -32768, 0]);
  });

  it('skips a LIST chunk of odd size before data', () => {
    const list = new Uint8Array([76, 73, 83, 84, 3, 0, 0, 0, 1, 2, 3, 0]);
    const result = readVoiceWav(wav({ before: list }));
    if (!result.ok) throw new Error(result.reason);
    expect(result.sound.samples.length).toBe(100);
    expect(result.sound.samples[0]).toBe(-50);
  });

  it('treats a data size of 0xFFFFFFFF as to the end of the file', () => {
    const result = readVoiceWav(wav({ dataSize: 0xffffffff, samples: 40 }));
    expect(result.ok && result.sound.samples.length).toBe(40);
  });

  it('reads a view with an offset into a larger buffer', () => {
    const file = new Uint8Array(encodeWav(Float32Array.from([0.25, -0.25])));
    const big = new Uint8Array(file.length + 7);
    big.set(file, 7);
    const result = readVoiceWav(big.subarray(7));
    if (!result.ok) throw new Error(result.reason);
    expect([...result.sound.samples]).toEqual([8192, -8192]);
  });

  it('refuses bad input with a reason and no exception', () => {
    const notWav = 'This is not a WAV file.';
    const format = 'The sound must be 16 kHz, mono, 16 bit.';
    expect(reasonOf(new Uint8Array(0))).toBe(notWav);
    expect(reasonOf(new Uint8Array(10))).toBe(notWav);
    expect(reasonOf(Uint8Array.from({ length: 500 }, (_, i) => (i * 37) % 251))).toBe(notWav);
    expect(reasonOf(wav({ cutAfterFmt: true }))).toBe(notWav);
    expect(reasonOf(wav({ channels: 2 }))).toBe(format);
    expect(reasonOf(wav({ bits: 8 }))).toBe(format);
    expect(reasonOf(wav({ rate: 44_100 }))).toBe(format);
    expect(reasonOf(wav({ samples: 0 }))).toBe('The recording is empty.');
    expect(reasonOf(wav({ samples: (MAX_VOICE_SECONDS + 1) * VOICE_SAMPLE_RATE }))).toBe('The recording is longer than 5 minutes.');
  });
});

describe('the longest length', () => {
  const soundOf = (seconds: number): Uint8Array => new Uint8Array(encodeSamples(new Int16Array(seconds * VOICE_SAMPLE_RATE)));

  it('refuses 301 s by default and reads it for a recording of a storyboard', () => {
    const bytes = soundOf(MAX_VOICE_SECONDS + 1);
    expect(reasonOf(bytes)).toBe('The recording is longer than 5 minutes.');
    const result = readVoiceWav(bytes, MAX_RECORDING_SECONDS);
    expect(result.ok && result.sound.durationSeconds).toBe(301);
  });

  it('refuses 901 s for a recording of a storyboard', () => {
    const result = readVoiceWav(soundOf(MAX_RECORDING_SECONDS + 1), MAX_RECORDING_SECONDS);
    expect(result.ok ? null : result.reason).toBe('The recording is longer than 15 minutes.');
  });

  it('keeps the largest file of the lab as it was', () => {
    expect(MAX_VOICE_BYTES).toBe(9_665_536);
  });
});

describe('readWav with a rate', () => {
  const RATE_24K = 24_000;

  it('reads a 24 kHz WAV with the right length', () => {
    const result = readWav(wav({ rate: RATE_24K, samples: 48_000 }), RATE_24K);
    if (!result.ok) throw new Error(result.reason);
    expect(result.sound.samples.length).toBe(48_000);
    expect(result.sound.durationSeconds).toBeCloseTo(2, 6);
  });

  it('refuses a 16 kHz WAV when 24 kHz is asked, and the other way round', () => {
    const at16 = wav({ rate: VOICE_SAMPLE_RATE });
    const at24 = wav({ rate: RATE_24K });
    const first = readWav(at16, RATE_24K);
    expect(first.ok).toBe(false);
    if (!first.ok) expect(first.reason).toBe('The sound must be 24 kHz, mono, 16 bit.');
    expect(readVoiceWav(at24).ok).toBe(false);
  });
});

describe('isAlmostSilent', () => {
  // The first whole sample value that reaches the limit.
  const LIMIT = Math.ceil(SILENT_PEAK * 32_768);

  it('is true below the limit and false from it on, above and below zero', () => {
    expect(isAlmostSilent(Int16Array.of(0, LIMIT - 1, 1 - LIMIT))).toBe(true);
    expect(isAlmostSilent(Int16Array.of(0, LIMIT, 0))).toBe(false);
    expect(isAlmostSilent(Int16Array.of(0, -LIMIT, 0))).toBe(false);
    expect(isAlmostSilent(Int16Array.of(0, 12_000, -32_768))).toBe(false);
  });

  it('is true without samples', () => {
    expect(isAlmostSilent(new Int16Array(0))).toBe(true);
  });
});
