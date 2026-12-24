import { MAX_ORIGINAL_BYTES, ORIGINAL_EXTENSIONS, RECORDING_NAME_LIMIT, type OriginalExtension, type OwnRecording } from '@/lib/story-voice';
import { DURATION_SLACK_SECONDS, isAlmostSilent, MAX_RECORDING_SECONDS, readVoiceWav, VOICE_SAMPLE_RATE } from '@/lib/wav';

/**
 * The sound of a file an author adds, taken out in the browser: only the sound is needed, so the picture is never decoded.
 * Mediabunny reads the files. It is under MPL-2.0 and used unchanged from npm; a changed copy of its files would have to
 * be published. This is the only file that names it, and it is loaded when the first file is read.
 */

/** What is kept beside the sound: the file as it came. */
export interface OriginalFile {
  blob: Blob;
  extension: OriginalExtension;
}

/** A sound that is ready to be saved. `original` null: there is none, or it is too large to keep. */
export interface SavableSound {
  wav: Blob;
  recording: OwnRecording;
  original: OriginalFile | null;
}

/** Its message can be shown. */
export class FileSoundError extends Error {}

type Mediabunny = typeof import('mediabunny');
type MediaInput = InstanceType<Mediabunny['Input']>;

interface SoundTimes {
  /** Undefined for a file without a picture. */
  videoOffsetSeconds?: number;
}

const SECONDS_PER_MINUTE = 60;

const MESSAGES = {
  extension: 'This kind of file cannot be read. Add an MP4, MOV, M4V, WebM, MKV, M4A, MP3, WAV, OGG, Opus, AAC or FLAC file.',
  damaged: 'The file could not be read. It may be damaged.',
  notLoaded: 'The part of the app that reads files could not be loaded. Reload the page and try again.',
  noSound: 'There is no sound in this file.',
  codec: 'This browser cannot read the sound of this file. Save the sound as M4A, MP3 or WAV and add that file.',
  silent: 'There is almost no sound in this file.',
};

/** Rounded up, so that a sound just over the limit does not read as the limit. */
function tooLongMessage(seconds: number): string {
  const whole = Math.ceil(seconds);
  const length = `${Math.floor(whole / SECONDS_PER_MINUTE)}:${String(whole % SECONDS_PER_MINUTE).padStart(2, '0')}`;
  return `The sound is ${length} long. A recording can have at most ${MAX_RECORDING_SECONDS / SECONDS_PER_MINUTE} minutes: cut the file and add the pieces.`;
}

function extensionOf(name: string): OriginalExtension {
  const ending = /\.([^.]+)$/.exec(name.trim())?.[1]?.toLowerCase();
  const extension = ORIGINAL_EXTENSIONS.find((known) => known === ending);
  if (extension === undefined) throw new FileSoundError(MESSAGES.extension);
  return extension;
}

async function loadMediabunny(): Promise<Mediabunny> {
  try {
    return await import('mediabunny');
  } catch {
    throw new FileSoundError(MESSAGES.notLoaded);
  }
}

/** Looks at the tracks before anything is converted: a file without sound or with too much of it is refused here. */
async function soundTimes(input: MediaInput): Promise<SoundTimes> {
  const sound = await input.getPrimaryAudioTrack();
  if (sound === null) throw new FileSoundError(MESSAGES.noSound);
  const picture = await input.getPrimaryVideoTrack();
  // What is before 0 is not in the WAV: the sound of an MP4 often starts at -0.02 s.
  const soundStart = Math.max(0, await sound.getFirstTimestamp());
  const seconds = (await sound.computeDuration()) - soundStart;
  if (seconds > MAX_RECORDING_SECONDS + DURATION_SLACK_SECONDS) throw new FileSoundError(tooLongMessage(seconds));
  if (picture === null) return {};
  return { videoOffsetSeconds: soundStart - Math.max(0, await picture.getFirstTimestamp()) };
}

async function convertToWav(mediabunny: Mediabunny, input: MediaInput, onProgress: (share: number) => void): Promise<ArrayBuffer> {
  const target = new mediabunny.BufferTarget();
  const conversion = await mediabunny.Conversion.init({
    input,
    output: new mediabunny.Output({ format: new mediabunny.WavOutputFormat(), target }),
    // Phones write a second sound track.
    tracks: 'primary',
    video: { discard: true },
    audio: { sampleRate: VOICE_SAMPLE_RATE, numberOfChannels: 1, codec: 'pcm-s16' },
    // Else the title and the cover picture are copied into the WAV, which may then be larger than the server takes.
    tags: {},
    showWarnings: false,
  });
  if (!conversion.isValid) throw new FileSoundError(MESSAGES.codec);
  conversion.onProgress = (share) => onProgress(share);
  await conversion.execute();
  if (target.buffer === null) throw new FileSoundError(MESSAGES.damaged);
  return target.buffer;
}

function checkSound(wav: ArrayBuffer): void {
  const read = readVoiceWav(new Uint8Array(wav), MAX_RECORDING_SECONDS);
  if (!read.ok) throw new FileSoundError(MESSAGES.damaged);
  if (isAlmostSilent(read.sound.samples)) throw new FileSoundError(MESSAGES.silent);
}

function recordingOf(file: File, { videoOffsetSeconds }: SoundTimes): OwnRecording {
  const name = file.name.trim().slice(0, RECORDING_NAME_LIMIT);
  return videoOffsetSeconds === undefined ? { source: 'sound-file', name } : { source: 'video-file', name, videoOffsetSeconds };
}

/** Reads the sound of a file as a 16 kHz mono WAV. `onProgress` gets 0 to 1. Rejects only with a `FileSoundError`. */
export async function soundOfFile(file: File, onProgress: (share: number) => void): Promise<SavableSound> {
  const extension = extensionOf(file.name);
  const mediabunny = await loadMediabunny();
  let input: MediaInput | null = null;
  try {
    input = new mediabunny.Input({ formats: mediabunny.ALL_FORMATS, source: new mediabunny.BlobSource(file) });
    const times = await soundTimes(input);
    const wav = await convertToWav(mediabunny, input, onProgress);
    checkSound(wav);
    return {
      wav: new Blob([wav], { type: 'audio/wav' }),
      recording: recordingOf(file, times),
      original: file.size > MAX_ORIGINAL_BYTES ? null : { blob: file, extension },
    };
  } catch (error) {
    throw error instanceof FileSoundError ? error : new FileSoundError(MESSAGES.damaged);
  } finally {
    input?.dispose();
  }
}
