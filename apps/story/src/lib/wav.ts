/**
 * The voice sound: 16 kHz, mono, 16-bit PCM. At most 5 minutes in the Script lab, 15 for a recording of a
 * storyboard. Pure: browser and server.
 */
export const VOICE_SAMPLE_RATE = 16_000;
export const MAX_VOICE_SECONDS = 300;
export const MAX_RECORDING_SECONDS = 900;
const BYTES_PER_SAMPLE = 2;
const HEADER_ALLOWANCE_BYTES = 64 * 1024;
const HEADER_BYTES = 44;
/** A recording may run a little over the limit before it is refused. */
export const DURATION_SLACK_SECONDS = 0.5;
const SECONDS_PER_MINUTE = 60;
/** A sound whose loudest sample is below this (of 1) holds no voice. */
export const SILENT_PEAK = 0.005;
const FULL_SCALE = 32_768;

/** The largest file a voice WAV of this length can be. */
export function wavBytes(maxSeconds: number): number {
  return maxSeconds * VOICE_SAMPLE_RATE * BYTES_PER_SAMPLE + HEADER_ALLOWANCE_BYTES;
}

export function tooLongReason(maxSeconds: number): string {
  return `The recording is longer than ${maxSeconds / SECONDS_PER_MINUTE} minutes.`;
}

export const MAX_VOICE_BYTES = wavBytes(MAX_VOICE_SECONDS);

export interface VoiceSound {
  samples: Int16Array;
  durationSeconds: number;
}

export type ReadWavResult = { ok: true; sound: VoiceSound } | { ok: false; reason: string };

const NOT_WAV = 'This is not a WAV file.';
const HERTZ_PER_KILOHERTZ = 1000;
const EMPTY = 'The recording is empty.';

function writeText(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}

/** Writes the 44-byte header and the samples; values are clipped to -1 to 1. */
export function encodeWav(samples: Float32Array): ArrayBuffer {
  return encodeSamples(
    Int16Array.from(samples, (value) => {
      const clipped = Math.max(-1, Math.min(1, Number.isNaN(value) ? 0 : value));
      return Math.round(clipped < 0 ? clipped * 32768 : clipped * 32767);
    }),
  );
}

/** Writes the 44-byte header and the samples as they are. */
export function encodeSamples(samples: Int16Array): ArrayBuffer {
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);
  writeText(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(view, 8, 'WAVE');
  writeText(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, VOICE_SAMPLE_RATE, true);
  view.setUint32(28, VOICE_SAMPLE_RATE * BYTES_PER_SAMPLE, true);
  view.setUint16(32, BYTES_PER_SAMPLE, true);
  view.setUint16(34, 16, true);
  writeText(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  samples.forEach((value, index) => view.setInt16(HEADER_BYTES + index * BYTES_PER_SAMPLE, value, true));
  return buffer;
}

/** No sample reaches `SILENT_PEAK`; true without samples. */
export function isAlmostSilent(samples: Int16Array): boolean {
  return samples.every((value) => Math.abs(value) / FULL_SCALE < SILENT_PEAK);
}

function readText(view: DataView, offset: number): string {
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
}

function wrongFormat(sampleRate: number): string {
  return `The sound must be ${sampleRate / HERTZ_PER_KILOHERTZ} kHz, mono, 16 bit.`;
}

function isFormat(view: DataView, body: number, sampleRate: number): boolean {
  return (
    view.getUint16(body, true) === 1 &&
    view.getUint16(body + 2, true) === 1 &&
    view.getUint32(body + 4, true) === sampleRate &&
    view.getUint16(body + 14, true) === 16
  );
}

/** Reads a mono 16-bit WAV of the given rate. Never trusts the header; never throws. */
export function readWav(bytes: Uint8Array, sampleRate: number, maxSeconds = MAX_VOICE_SECONDS): ReadWavResult {
  if (bytes.byteLength < 12) return { ok: false, reason: NOT_WAV };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readText(view, 0) !== 'RIFF' || readText(view, 8) !== 'WAVE') return { ok: false, reason: NOT_WAV };

  let hasFormat = false;
  let position = 12;
  while (position + 8 <= bytes.byteLength) {
    const id = readText(view, position);
    const size = view.getUint32(position + 4, true);
    const body = position + 8;
    if (id === 'fmt ') {
      if (size < 16 || body + 16 > bytes.byteLength) return { ok: false, reason: NOT_WAV };
      if (!isFormat(view, body, sampleRate)) return { ok: false, reason: wrongFormat(sampleRate) };
      hasFormat = true;
    } else if (id === 'data') {
      if (!hasFormat) return { ok: false, reason: NOT_WAV };
      const count = Math.floor(Math.min(size, bytes.byteLength - body) / BYTES_PER_SAMPLE);
      if (count === 0) return { ok: false, reason: EMPTY };
      const durationSeconds = count / sampleRate;
      if (durationSeconds > maxSeconds + DURATION_SLACK_SECONDS) return { ok: false, reason: tooLongReason(maxSeconds) };
      const samples = new Int16Array(count);
      for (let i = 0; i < count; i += 1) samples[i] = view.getInt16(body + i * BYTES_PER_SAMPLE, true);
      return { ok: true, sound: { samples, durationSeconds } };
    }
    position = body + size + (size % 2);
  }
  return { ok: false, reason: hasFormat ? EMPTY : NOT_WAV };
}

/** Reads a voice WAV: 16 kHz, mono, 16 bit. Never trusts the header; never throws. */
export function readVoiceWav(bytes: Uint8Array, maxSeconds = MAX_VOICE_SECONDS): ReadWavResult {
  return readWav(bytes, VOICE_SAMPLE_RATE, maxSeconds);
}
