import { describe, expect, it, vi } from 'vitest';
import { joinVoice, type JoinedRun, type Transcript } from '@visual-flow/story-core';
import { VOICE_SAMPLE_RATE, readVoiceWav } from '@/lib/wav';
import { MAX_JOINED_SECONDS, joinSound, joinedSoundSchema } from '../joined-sound';

const RATE = VOICE_SAMPLE_RATE;
const run = (recordingId: string, fromSeconds: number, toSeconds: number, startSeconds: number): JoinedRun => ({ recordingId, fromSeconds, toSeconds, startSeconds });
/** Samples that all differ from their neighbours, and none is silent. */
const ramp = (seconds: number, first = 1): Int16Array => Int16Array.from({ length: Math.round(seconds * RATE) }, (_, index) => first + (index % 20_000));
const flat = (seconds: number, value: number): Int16Array => new Int16Array(Math.round(seconds * RATE)).fill(value);

async function samplesOf(runs: readonly JoinedRun[], durationSeconds: number, sounds: Readonly<Record<string, Int16Array>>): Promise<Int16Array> {
  const wav = await joinSound(runs, durationSeconds, async (id) => sounds[id] ?? null);
  const read = readVoiceWav(wav ?? new Uint8Array());
  if (!read.ok) throw new Error(read.reason);
  return read.sound.samples;
}
/** Compared as buffers: much faster than sample by sample. */
const isSame = (a: Int16Array, b: Int16Array): boolean => Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));

describe('joinSound', () => {
  it('gives the same samples for a whole recording, in one run or in two halves', async () => {
    const sound = ramp(2);
    expect(isSame(await samplesOf([run('r1', 0, 2, 0)], 2, { r1: sound }), sound)).toBe(true);
    expect(isSame(await samplesOf([run('r1', 0, 0.77773, 0), run('r1', 0.77773, 2, 0.77773)], 2, { r1: sound }), sound)).toBe(true);
  });

  it('is silent before, between and after the runs', async () => {
    const joined = await samplesOf([run('r1', 0.5, 1, 1), run('r2', 0, 0.5, 2)], 3, { r1: ramp(1), r2: flat(0.5, 7) });
    const expected = new Int16Array(3 * RATE);
    expected.set(ramp(1).subarray(RATE / 2), RATE);
    expected.set(flat(0.5, 7), 2 * RATE);
    expect(isSame(joined, expected)).toBe(true);
  });

  it('is silent where a run goes past the end of its recording', async () => {
    const joined = await samplesOf([run('r1', 0.5, 2, 0), run('r1', 5, 5.5, 1.5)], 2, { r1: flat(1, 7) });
    const expected = new Int16Array(2 * RATE);
    expected.fill(7, 0, RATE / 2);
    expect(isSame(joined, expected)).toBe(true);
  });

  it('cuts what goes past the end of the sound', async () => {
    const joined = await samplesOf([run('r1', 0, 1, 0.005), run('r1', 0, 0.001, 1.002)], 1, { r1: flat(1, 7) });
    expect(joined).toHaveLength(RATE);
    expect(joined[RATE - 1]).toBe(7);
  });

  it('asks for each recording once', async () => {
    const soundOf = vi.fn(async (_id: string) => flat(1, 7));
    await joinSound([run('r1', 0, 1, 0), run('r2', 0, 1, 1), run('r1', 0, 1, 2)], 3, soundOf);
    expect(soundOf.mock.calls).toEqual([['r1'], ['r2']]);
  });

  it('is null when a sound is missing', async () => {
    expect(await joinSound([run('r1', 0, 1, 0), run('r2', 0, 1, 1)], 2, async (id) => (id === 'r1' ? flat(1, 7) : null))).toBeNull();
  });

  it('has the sound of every word where the joined transcript has the word', async () => {
    const WORDS = 8;
    const transcript: Transcript = { words: Array.from({ length: WORDS }, (_, index) => ({ text: `w${index + 1}`, startSeconds: index * 0.5 + 0.1, endSeconds: index * 0.5 + 0.4 })), durationSeconds: WORDS / 2 };
    /** The value of a word: its number, in thousands for the second recording. */
    const soundWith = (factor: number): Int16Array => {
      const sound = new Int16Array(transcript.durationSeconds * RATE);
      transcript.words.forEach(({ startSeconds, endSeconds }, index) => sound.fill((index + 1) * factor, Math.round(startSeconds * RATE), Math.round(endSeconds * RATE)));
      return sound;
    };
    const second: Transcript = { ...transcript, words: transcript.words.map((word) => ({ ...word, text: `${word.text}000` })) };
    const joined = joinVoice(
      [
        { parts: [{ recordingId: 'r1', fromSeconds: 2, toSeconds: 4 }], silentSeconds: 0 },
        { parts: [], silentSeconds: 1.23 },
        { parts: [{ recordingId: 'r2', fromSeconds: 0.5, toSeconds: 1.5 }, { recordingId: 'r1', fromSeconds: 0, toSeconds: 1 }], silentSeconds: 0 },
        { parts: [{ recordingId: 'r1', fromSeconds: 1, toSeconds: 2 }], silentSeconds: 0 },
      ],
      { r1: transcript, r2: second },
    );
    const { words, durationSeconds } = joined.transcript;
    const samples = await samplesOf(joined.runs, durationSeconds, { r1: soundWith(1), r2: soundWith(1000) });
    expect(words.map(({ text }) => text)).toEqual(['w5', 'w6', 'w7', 'w8', 'w2000', 'w3000', 'w1', 'w2', 'w3', 'w4']);
    expect(words.map(({ startSeconds, endSeconds }) => `w${samples[Math.round(((startSeconds + endSeconds) / 2) * RATE)]}`)).toEqual(words.map(({ text }) => text));
  });
});

describe('joinedSoundSchema', () => {
  const isValid = (runs: unknown[], durationSeconds: unknown = 2): boolean => joinedSoundSchema.safeParse({ runs, durationSeconds }).success;

  it('takes runs that end up to 0.01 s after the sound', () => {
    expect(isValid([run('r1', 1, 3, 0)])).toBe(true);
    expect(isValid([run('r1', 1, 3, 0.01)])).toBe(true);
    expect(isValid([run('r1', 1, 3, 0.02)])).toBe(false);
  });

  it('takes 1 to 2000 runs, and leaves a long sound to the route', () => {
    expect(isValid([])).toBe(false);
    expect(isValid(Array(2000).fill(run('r1', 0, 1, 0)))).toBe(true);
    expect(isValid(Array(2001).fill(run('r1', 0, 1, 0)))).toBe(false);
    expect(isValid([run('r1', 0, 1, 0)], MAX_JOINED_SECONDS + 1)).toBe(true);
  });

  it.each([
    ['an id that is a path', run('../r1', 0, 1, 0)],
    ['a run without a length', run('r1', 1, 1, 0)],
    ['a run that ends before it starts', run('r1', 1, 0, 0)],
    ['a time below 0', run('r1', 0, 1, -1)],
    ['an unknown field', { ...run('r1', 0, 1, 0), file: 'x' }],
  ])('refuses %s', (_name, bad) => {
    expect(isValid([bad])).toBe(false);
  });
});
