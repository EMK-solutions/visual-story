import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  Conversion,
  EncodedAudioPacketSource,
  EncodedPacket,
  EncodedVideoPacketSource,
  Input,
  InputAudioTrack,
  MovOutputFormat,
  Output,
  WavOutputFormat,
} from 'mediabunny';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_ORIGINAL_BYTES, RECORDING_NAME_LIMIT } from '@/lib/story-voice';
import { readVoiceWav, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { FileSoundError, soundOfFile } from '../file-sound';

const DAMAGED = 'The file could not be read. It may be damaged.';
const WRONG_KIND = 'This kind of file cannot be read. Add an MP4, MOV, M4V, WebM, MKV, M4A, MP3, WAV, OGG, Opus, AAC or FLAC file.';

interface Tone {
  seconds: number;
  rate?: number;
  channels?: number;
  /** 0 to 1. */
  loudness?: number;
  startSeconds?: number;
}

interface Made {
  name: string;
  format: WavOutputFormat | MovOutputFormat;
  tone?: Tone;
  /** When the picture starts; left out: no picture. */
  pictureStart?: number;
  title?: string;
}

function toneSample({ seconds, rate = 48_000, channels = 2, loudness = 0.5, startSeconds = 0 }: Tone): AudioSample {
  const data = new Int16Array(seconds * rate * channels);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.round(Math.sin((Math.floor(i / channels) / rate) * 2 * Math.PI * 220) * loudness * 32_767);
  return new AudioSample({ data, format: 's16', numberOfChannels: channels, sampleRate: rate, timestamp: startSeconds });
}

async function addPicture(source: EncodedVideoPacketSource, start: number): Promise<void> {
  const decoderConfig = { codec: 'vp09.00.10.08', codedWidth: 64, codedHeight: 64 };
  for (let i = 0; i < 4; i += 1) {
    await source.add(new EncodedPacket(Uint8Array.of(1, 2, 3, i), 'key', start + i * 0.25, 0.25), { decoderConfig });
  }
}

const fileOf = (target: BufferTarget, name: string): File => {
  if (target.buffer === null) throw new Error('Nothing was written');
  return new File([target.buffer], name);
};

async function madeFile({ name, format, tone, pictureStart, title }: Made): Promise<File> {
  const target = new BufferTarget();
  const output = new Output({ format, target });
  const sound = new AudioSampleSource({ codec: 'pcm-s16' });
  const picture = new EncodedVideoPacketSource('vp9');
  if (tone !== undefined) output.addAudioTrack(sound);
  if (pictureStart !== undefined) output.addVideoTrack(picture);
  if (title !== undefined) output.setMetadataTags({ title });
  await output.start();
  if (tone !== undefined) {
    const sample = toneSample(tone);
    await sound.add(sample);
    sample.close();
  }
  if (pictureStart !== undefined) await addPicture(picture, pictureStart);
  await output.finalize();
  return fileOf(target, name);
}

/** A sound whose codec Node has no decoder for, as a browser may have none. */
async function aacFile(): Promise<File> {
  const target = new BufferTarget();
  const output = new Output({ format: new MovOutputFormat(), target });
  const sound = new EncodedAudioPacketSource('aac');
  output.addAudioTrack(sound);
  await output.start();
  const decoderConfig = { codec: 'mp4a.40.2', sampleRate: 48_000, numberOfChannels: 2, description: Uint8Array.of(0x11, 0x90) };
  await sound.add(new EncodedPacket(new Uint8Array(32), 'key', 0, 1024 / 48_000), { decoderConfig });
  await output.finalize();
  return fileOf(target, 'talk.m4a');
}

const wavFile = (tone: Tone, more: Partial<Made> = {}): Promise<File> => madeFile({ name: 'talk.wav', format: new WavOutputFormat(), tone, ...more });
const movFile = (more: Partial<Made> = {}): Promise<File> => madeFile({ name: 'talk.mov', format: new MovOutputFormat(), ...more });
const ignore = (): void => undefined;

async function refusal(file: File): Promise<string> {
  const error: unknown = await soundOfFile(file, ignore).then(() => null, (reason: unknown) => reason);
  if (!(error instanceof FileSoundError)) throw new Error(`Not refused as expected: ${String(error)}`);
  return error.message;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('mediabunny');
  vi.resetModules();
});

describe('soundOfFile', () => {
  it('makes a 16 kHz mono WAV of a sound file and keeps the file', async () => {
    const file = await wavFile({ seconds: 2 });
    const shares: number[] = [];
    const { wav, recording, original } = await soundOfFile(file, (share) => shares.push(share));

    const read = readVoiceWav(new Uint8Array(await wav.arrayBuffer()));
    if (!read.ok) throw new Error(read.reason);
    expect(read.sound.durationSeconds).toBeCloseTo(2, 2);
    expect(wav.type).toBe('audio/wav');
    expect(recording).toEqual({ source: 'sound-file', name: 'talk.wav' });
    expect(original?.blob).toBe(file);
    expect(original?.extension).toBe('wav');
    expect(shares.at(-1)).toBe(1);
    expect(shares.every((share) => share >= 0 && share <= 1)).toBe(true);
  });

  it('leaves the title of the file out of the WAV', async () => {
    const plain = await wavFile({ seconds: 1 });
    const titled = await wavFile({ seconds: 1 }, { title: 'x'.repeat(5000) });
    expect(titled.size).toBeGreaterThan(plain.size + 4000);
    expect((await soundOfFile(titled, ignore)).wav.size).toBe((await soundOfFile(plain, ignore)).wav.size);
  });

  it('cuts a long name', async () => {
    const { recording } = await soundOfFile(await wavFile({ seconds: 1 }, { name: `  ${'n'.repeat(300)}.wav` }), ignore);
    expect(recording.name).toBe('n'.repeat(RECORDING_NAME_LIMIT));
  });

  it('knows how much later than the picture the sound of a video starts', async () => {
    const late = await soundOfFile(await movFile({ tone: { seconds: 1, startSeconds: 0.5 }, pictureStart: 0 }), ignore);
    expect(late.recording.source).toBe('video-file');
    expect(late.recording.videoOffsetSeconds).toBeCloseTo(0.5, 3);
    const read = readVoiceWav(new Uint8Array(await late.wav.arrayBuffer()));
    expect(read.ok && read.sound.durationSeconds).toBeCloseTo(1, 2);

    const together = await soundOfFile(await movFile({ tone: { seconds: 1 }, pictureStart: 0 }), ignore);
    expect(together.recording).toEqual({ source: 'video-file', name: 'talk.mov', videoOffsetSeconds: 0 });
  });

  it('counts a sound that starts before 0 from 0', async () => {
    const file = await movFile({ tone: { seconds: 1 }, pictureStart: 0 });
    vi.spyOn(InputAudioTrack.prototype, 'getFirstTimestamp').mockResolvedValue(-0.02);
    expect((await soundOfFile(file, ignore)).recording.videoOffsetSeconds).toBe(0);
  });

  it('reads an extension in capitals', async () => {
    const { original } = await soundOfFile(await movFile({ name: 'TALK.MOV', tone: { seconds: 1 }, pictureStart: 0 }), ignore);
    expect(original?.extension).toBe('mov');
  });

  it('uses the sound of a file above 4 GB and does not keep the file', async () => {
    const file = await wavFile({ seconds: 1 });
    // Only once it is read: Mediabunny would read ahead to where the size says the file ends.
    const claimSize = (): void => void Object.defineProperty(file, 'size', { value: MAX_ORIGINAL_BYTES + 1, configurable: true });
    const { wav, original } = await soundOfFile(file, claimSize);
    expect(file.size).toBe(MAX_ORIGINAL_BYTES + 1);
    expect(original).toBeNull();
    expect(wav.size).toBeGreaterThan(VOICE_SAMPLE_RATE);
  });
});

describe('a file that is refused', () => {
  it.each(['talk.pdf', 'talk', 'mp4', 'talk.'])('has another ending: %s', async (name) => {
    expect(await refusal(new File(['x'], name))).toBe(WRONG_KIND);
  });

  it('is damaged or empty', async () => {
    const noise = Uint8Array.from({ length: 1000 }, (_, index) => (index * 73 + 41) % 251);
    expect(await refusal(new File([noise], 'talk.mp4'))).toBe(DAMAGED);
    expect(await refusal(new File([], 'talk.mp4'))).toBe(DAMAGED);
  });

  it('has no sound, or almost none', async () => {
    expect(await refusal(await movFile({ pictureStart: 0 }))).toBe('There is no sound in this file.');
    expect(await refusal(await wavFile({ seconds: 1, loudness: 0.002 }))).toBe('There is almost no sound in this file.');
  });

  it('is too long, before anything is converted', async () => {
    const init = vi.spyOn(Conversion, 'init');
    const file = await wavFile({ seconds: 901, rate: 8000, channels: 1 });
    expect(await refusal(file)).toBe('The sound is 15:01 long. A recording can have at most 15 minutes: cut the file and add the pieces.');
    expect(init).not.toHaveBeenCalled();
  });

  it('has a sound that cannot be decoded here', async () => {
    expect(await refusal(await aacFile())).toBe('This browser cannot read the sound of this file. Save the sound as M4A, MP3 or WAV and add that file.');
  });

  it('closes the file also then', async () => {
    const dispose = vi.spyOn(Input.prototype, 'dispose');
    await refusal(await movFile({ pictureStart: 0 }));
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('cannot be read when Mediabunny does not load', async () => {
    vi.resetModules();
    vi.doMock('mediabunny', () => {
      throw new Error('offline');
    });
    const fresh = await import('../file-sound');
    await expect(fresh.soundOfFile(new File(['x'], 'talk.mp4'), ignore)).rejects.toThrow(
      'The part of the app that reads files could not be loaded. Reload the page and try again.',
    );
  });
});
