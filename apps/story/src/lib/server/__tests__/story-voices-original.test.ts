import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withoutRecording, type NewRecording } from '@/lib/story-voice';
import { VOICE_SAMPLE_RATE, encodeSamples } from '@/lib/wav';

type Voices = typeof import('../story-voices');

const video: NewRecording = { source: 'video-file', name: 'Talk.mov' };
const generated: NewRecording = { source: 'generated', name: 'Scene 1', spokenText: 'Hello.', voiceName: 'Kore' };
const wav = new Uint8Array(encodeSamples(new Int16Array(VOICE_SAMPLE_RATE / 2).fill(7)));
const PIECES = [Uint8Array.of(0, 255, 13, 10), new Uint8Array(100_000).fill(200), Uint8Array.of(1)];
const FILE = Buffer.concat(PIECES);

/** The pieces one by one; `between` runs after the first. */
async function* sent(pieces: readonly Uint8Array[] = PIECES, between: () => Promise<unknown> = async () => undefined): AsyncGenerator<Uint8Array> {
  for (const [index, piece] of pieces.entries()) {
    if (index === 1) await between();
    yield piece;
  }
}

let tmp = '';
let id = '';
let voices: Voices;
const file = (name: string) => path.join(tmp, 'storyboards', id, 'voice', name);
const filesNow = () => readdirSync(file('')).sort();
const originalOf = async (recordingId: string) => (await voices.readVoice(id))?.recordings.find((recording) => recording.id === recordingId)?.originalFile;

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'story-voices-original-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  const storyboards = await import('../storyboards');
  voices = await import('../story-voices');
  id = (await storyboards.createStoryboard('Story')).id;
  await voices.addRecording(id, video, wav);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

describe('saveOriginal', () => {
  it('keeps the bytes of several pieces unchanged and names the file in the document', async () => {
    const result = await voices.saveOriginal(id, 'r1', 'mov', sent(), FILE.byteLength);
    expect(result).toEqual({ kind: 'ok', value: await voices.readVoice(id) });
    expect(await originalOf('r1')).toBe('r1.original.mov');
    expect(readFileSync(file('r1.original.mov')).equals(FILE)).toBe(true);
    expect(filesNow()).toEqual(['r1.original.mov', 'r1.wav', 'voice.json']);
  });

  it('refuses a file that is too large and keeps the one before', async () => {
    await voices.saveOriginal(id, 'r1', 'mov', sent());
    expect(await voices.saveOriginal(id, 'r1', 'mov', sent([...PIECES, Uint8Array.of(2)]), FILE.byteLength)).toEqual({ kind: 'too-large' });
    expect(readFileSync(file('r1.original.mov')).equals(FILE)).toBe(true);
    expect(filesNow()).toEqual(['r1.original.mov', 'r1.wav', 'voice.json']);
  });

  it.each([
    ['at once', []],
    ['halfway', PIECES],
  ])('changes nothing when the source fails %s', async (_, pieces) => {
    const before = await voices.readVoice(id);
    async function* broken() {
      yield* pieces;
      throw new Error('connection lost');
    }
    await expect(voices.saveOriginal(id, 'r1', 'mov', broken())).rejects.toThrow('connection lost');
    expect(await voices.readVoice(id)).toEqual(before);
    expect(filesNow()).toEqual(['r1.wav', 'voice.json']);
  });

  it('leaves no file when the recording is deleted during the upload, which does not hold the deletion up', async () => {
    const remove = () => voices.changeVoice(id, (voice) => withoutRecording(voice, 'r1'));
    expect(await voices.saveOriginal(id, 'r1', 'mov', sent(PIECES, remove))).toEqual({ kind: 'missing' });
    expect(filesNow()).toEqual(['voice.json']);
  });

  it('keeps one file when another type comes later, and removes it with the recording', async () => {
    await voices.saveOriginal(id, 'r1', 'mov', sent());
    await voices.saveOriginal(id, 'r1', 'mp4', sent([Uint8Array.of(9)]));
    expect(await originalOf('r1')).toBe('r1.original.mp4');
    expect([...readFileSync(file('r1.original.mp4'))]).toEqual([9]);
    expect(filesNow()).toEqual(['r1.original.mp4', 'r1.wav', 'voice.json']);
    await voices.changeVoice(id, (voice) => withoutRecording(voice, 'r1'));
    expect(filesNow()).toEqual(['voice.json']);
  });

  it('replaces a file of the same type', async () => {
    await voices.saveOriginal(id, 'r1', 'mov', sent());
    expect(await voices.saveOriginal(id, 'r1', 'mov', sent([Uint8Array.of(9)]))).toMatchObject({ kind: 'ok' });
    expect([...readFileSync(file('r1.original.mov'))]).toEqual([9]);
  });

  it('refuses a generated recording and unknown ids without reading the file', async () => {
    await voices.addRecording(id, generated, wav);
    const read = vi.fn(async () => undefined);
    const unread = () => sent([PIECES[0], PIECES[1]], read);
    expect(await voices.saveOriginal(id, 'r2', 'mp3', unread())).toEqual({ kind: 'invalid' });
    for (const bad of ['r3', '../r1', 'r0']) expect(await voices.saveOriginal(id, bad, 'mp3', unread())).toEqual({ kind: 'missing' });
    for (const bad of ['../x', 'nobody-made-abcdef']) expect(await voices.saveOriginal(bad, 'r1', 'mp3', unread())).toEqual({ kind: 'missing' });
    expect(read).not.toHaveBeenCalled();
    expect(filesNow()).toEqual(['r1.wav', 'r2.wav', 'voice.json']);
  });
});
