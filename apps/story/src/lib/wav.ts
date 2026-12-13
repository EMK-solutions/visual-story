/** The voice sound: 16 kHz, mono, 16-bit PCM, at most 5 minutes. Pure: browser and server. */
export const VOICE_SAMPLE_RATE = 16_000;
export const MAX_VOICE_SECONDS = 300;
const BYTES_PER_SAMPLE = 2;
const HEADER_ALLOWANCE_BYTES = 64 * 1024;
const HEADER_BYTES = 44;
/** A recording may run a little over the limit before it is refused. */
const DURATION_SLACK_SECONDS = 0.5;

export const MAX_VOICE_BYTES = MAX_VOICE_SECONDS * VOICE_SAMPLE_RATE * BYTES_PER_SAMPLE + HEADER_ALLOWANCE_BYTES;

export interface VoiceSound {
  samples: Int16Array;
  durationSeconds: number;
}

export type ReadWavResult = { ok: true; sound: VoiceSound } | { ok: false; reason: string };

const NOT_WAV = 'This is not a WAV file.';
const WRONG_FORMAT = 'The sound must be 16 kHz, mono, 16 bit.';
const TOO_LONG = 'The recording is longer than 5 minutes.';
const EMPTY = 'The recording is empty.';

function writeText(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}

/** Writes the 44-byte header and the samples; values are clipped to -1 to 1. */
export function encodeWav(samples: Float32Array): ArrayBuffer {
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
  samples.forEach((value, index) => {
    const clipped = Math.max(-1, Math.min(1, Number.isNaN(value) ? 0 : value));
    view.setInt16(HEADER_BYTES + index * BYTES_PER_SAMPLE, Math.round(clipped < 0 ? clipped * 32768 : clipped * 32767), true);
  });
  return buffer;
}

function readText(view: DataView, offset: number): string {
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
}

function isVoiceFormat(view: DataView, body: number): boolean {
  return (
    view.getUint16(body, true) === 1 &&
    view.getUint16(body + 2, true) === 1 &&
    view.getUint32(body + 4, true) === VOICE_SAMPLE_RATE &&
    view.getUint16(body + 14, true) === 16
  );
}

/** Reads a voice WAV. Never trusts the header; never throws. */
export function readVoiceWav(bytes: Uint8Array): ReadWavResult {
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
      if (!isVoiceFormat(view, body)) return { ok: false, reason: WRONG_FORMAT };
      hasFormat = true;
    } else if (id === 'data') {
      if (!hasFormat) return { ok: false, reason: NOT_WAV };
      const count = Math.floor(Math.min(size, bytes.byteLength - body) / BYTES_PER_SAMPLE);
      if (count === 0) return { ok: false, reason: EMPTY };
      const durationSeconds = count / VOICE_SAMPLE_RATE;
      if (durationSeconds > MAX_VOICE_SECONDS + DURATION_SLACK_SECONDS) return { ok: false, reason: TOO_LONG };
      const samples = new Int16Array(count);
      for (let i = 0; i < count; i += 1) samples[i] = view.getInt16(body + i * BYTES_PER_SAMPLE, true);
      return { ok: true, sound: { samples, durationSeconds } };
    }
    position = body + size + (size % 2);
  }
  return { ok: false, reason: hasFormat ? EMPTY : NOT_WAV };
}
