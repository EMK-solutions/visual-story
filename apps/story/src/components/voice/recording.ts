import { encodeWav, MAX_VOICE_SECONDS, SILENT_PEAK, VOICE_SAMPLE_RATE } from '@/lib/wav';

/** Why a recording ended by itself: the microphone went away, or the browser's recorder failed. */
export type EndReason = 'disconnected' | 'failed';

/** A recording as a 16 kHz mono WAV, ready to be played and transcribed. */
export interface RecordedSound {
  wav: Blob;
  durationSeconds: number;
  isSilent: boolean;
  /** What the browser recorded, in its own format and better quality. */
  original?: Blob;
}

export interface RecordingSession {
  /** Also releases the microphone. A second call gives the same promise. Rejects with an `UnpreparedRecordingError` when only the browser's file is there. */
  stop(): Promise<RecordedSound>;
  /** Releases the microphone and keeps nothing. */
  cancel(): void;
  /** 0 to 1, for the level bar. */
  level(): number;
  elapsedSeconds(): number;
}

const BITS_PER_SECOND = 128_000;
const FLOOR_DB = -60;
const ANALYSER_SIZE = 1024;
/** How long the browser has after an error to hand over what it recorded. */
const FAILED_WAIT_MS = 1_000;
const UNSUPPORTED = 'UnsupportedError';

const MESSAGES = {
  denied:
    'The browser may not use the microphone. Allow it with the icon beside the address, and check Windows Settings › Privacy › Microphone. Then press Record again. If the browser never asks, as in the pane of the Claude app, open this page in Chrome or Edge.',
  missing: 'No microphone was found. Connect one and press Record again.',
  busy: 'The microphone is used by another program, or Windows blocks it. Close that program and press Record again.',
  unsupported: "This browser can't record here. Open this page at http://localhost in Chrome or Edge.",
  other: 'The recording did not work. Press Record again.',
};

/** The words for a failed microphone, by the error's name. */
export function microphoneMessage(error: unknown): string {
  const name = typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return MESSAGES.denied;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return MESSAGES.missing;
    case 'NotReadableError':
      return MESSAGES.busy;
    case UNSUPPORTED:
      return MESSAGES.unsupported;
    default:
      return MESSAGES.other;
  }
}

/** Loudness of a block of samples: -60 dB to 0 dB maps to 0 to 1. */
export function levelOf(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const value of samples) sum += value * value;
  const rms = Math.sqrt(sum / samples.length);
  if (!(rms > 0)) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(1, (db - FLOOR_DB) / -FLOOR_DB));
}

function monoSamples(buffer: AudioBuffer, maxSeconds: number): Float32Array {
  const length = Math.min(buffer.length, maxSeconds * VOICE_SAMPLE_RATE);
  const channels = Math.max(1, buffer.numberOfChannels);
  const mono = new Float32Array(length);
  for (let channel = 0; channel < channels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) mono[i] += data[i] / channels;
  }
  return mono;
}

/** Decodes what the browser recorded, converts it to 16 kHz mono and writes the WAV. What is longer than `maxSeconds` is cut. */
export async function toVoiceSound(recording: Blob, maxSeconds = MAX_VOICE_SECONDS): Promise<RecordedSound> {
  const context = new OfflineAudioContext(1, 1, VOICE_SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await recording.arrayBuffer());
  const samples = monoSamples(buffer, maxSeconds);
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  return {
    wav: new Blob([encodeWav(samples)], { type: 'audio/wav' }),
    durationSeconds: samples.length / VOICE_SAMPLE_RATE,
    isSilent: peak < SILENT_PEAK,
    original: recording,
  };
}

/** The microphone gave a recording, and no sound could be made of it. `cause`: why; `file`: what the browser recorded. */
export class UnpreparedRecordingError extends Error {
  constructor(
    readonly file: Blob,
    cause: unknown,
  ) {
    super('The recording could not be prepared.', { cause });
  }
}

/** `toVoiceSound` that gives the recording back when it fails. */
export async function prepareRecording(recording: Blob, maxSeconds = MAX_VOICE_SECONDS): Promise<RecordedSound> {
  try {
    return await toVoiceSound(recording, maxSeconds);
  } catch (error) {
    // There is nothing to keep of an empty one.
    throw recording.size === 0 ? error : new UnpreparedRecordingError(recording, error);
  }
}

function unsupportedError(): Error {
  const error = new Error('Recording is not supported here.');
  error.name = UNSUPPORTED;
  return error;
}

/**
 * Asks for the microphone and starts recording. Every way out (stop, cancel, an
 * error while opening) stops the tracks and closes the audio context.
 * `onEnded`: the recording ended by itself. `stop` still gives the sound so far; it rejects when the
 * browser hands nothing over. After `failed` the microphone is already released.
 */
export async function openRecording(onEnded: (reason: EndReason) => void, maxSeconds = MAX_VOICE_SECONDS): Promise<RecordingSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw unsupportedError();
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  let context: AudioContext | null = null;
  let isReleased = false;
  let isCancelled = false;
  const endedTracks = stream.getTracks().map((track) => {
    const handler = () => {
      if (!isReleased) onEnded('disconnected');
    };
    track.addEventListener('ended', handler);
    return { track, handler };
  });

  const release = () => {
    if (isReleased) return;
    isReleased = true;
    for (const { track, handler } of endedTracks) {
      track.removeEventListener('ended', handler);
      track.stop();
    }
    context?.close().catch(() => undefined);
  };

  try {
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: BITS_PER_SECOND });
    context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = ANALYSER_SIZE;
    context.createMediaStreamSource(stream).connect(analyser);
    const block = new Float32Array(analyser.fftSize);

    let stopping: Promise<RecordedSound> | null = null;
    const chunks: Blob[] = [];
    const finished = new Promise<Blob>((resolve) => {
      const finish = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = finish;
      recorder.onerror = () => {
        // By the standard the data and `stop` follow the error; not every browser may keep to it.
        setTimeout(finish, FAILED_WAIT_MS);
        release();
        if (stopping === null) onEnded('failed');
      };
    });
    recorder.start();
    const startedAt = Date.now();

    return {
      stop() {
        stopping ??= (async () => {
          try {
            if (isCancelled) throw new Error('The recording was cancelled.');
            if (recorder.state !== 'inactive') recorder.stop();
            const blob = await finished;
            release();
            if (blob.size === 0) throw new Error('The browser recorded nothing.');
            return await prepareRecording(blob, maxSeconds);
          } finally {
            release();
          }
        })();
        return stopping;
      },
      cancel() {
        isCancelled = true;
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // Already stopped; the tracks are released below either way.
        }
        release();
      },
      level() {
        if (isReleased) return 0;
        analyser.getFloatTimeDomainData(block);
        return levelOf(block);
      },
      elapsedSeconds: () => (Date.now() - startedAt) / 1000,
    };
  } catch (error) {
    release();
    throw error;
  }
}
