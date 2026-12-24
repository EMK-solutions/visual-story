import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_VOICE, MAX_RECORDINGS, withSceneChanges, withoutRecording, type NewRecording, type StoryVoice } from '@/lib/story-voice';
import { VOICE_SAMPLE_RATE, encodeSamples } from '@/lib/wav';

type Voices = typeof import('../story-voices');
type Storyboards = typeof import('../storyboards');

const take: NewRecording = { source: 'microphone', name: 'Take' };
const generated: NewRecording = { source: 'generated', name: 'Scene 1', spokenText: 'Hello.', voiceName: 'Kore' };
const words = { service: 'invented', transcript: { words: [{ text: 'Hello', startSeconds: 0, endSeconds: 0.4 }], durationSeconds: 0.5 } };
const wav = (seconds = 0.5, value = 7) => new Uint8Array(encodeSamples(new Int16Array(seconds * VOICE_SAMPLE_RATE).fill(value)));
const part = (recordingId: string, toSeconds = 0.5) => ({ recordingId, fromSeconds: 0, toSeconds });
const NOBODYS = 'nobody-made-abcdef';

let tmp = '';
let id = '';
let voices: Voices;
let storyboards: Storyboards;
const storyFolder = () => path.join(tmp, 'storyboards', id);
const file = (name: string) => path.join(storyFolder(), 'voice', name);
const filesNow = () => (existsSync(file('')) ? readdirSync(file('')).sort() : []);

async function add(recording: NewRecording = take, sound: Uint8Array = wav()): Promise<string> {
  const result = await voices.addRecording(id, recording, sound);
  if (result.kind !== 'ok') throw new Error(result.kind);
  return result.value.recordingId;
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'story-voices-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  storyboards = await import('../storyboards');
  voices = await import('../story-voices');
  id = (await storyboards.createStoryboard('Story')).id;
});

afterEach(() => {
  const drafts = filesNow().filter((name) => name.endsWith('.tmp'));
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  expect(drafts).toEqual([]);
});

describe('reading', () => {
  it('answers an empty voice before there is one, and writes nothing', async () => {
    expect(await voices.readVoice(id)).toEqual(EMPTY_VOICE);
    expect(await voices.readVoiceView(id)).toEqual({ voice: EMPTY_VOICE, transcripts: {} });
    expect(await voices.changeVoice(id, (voice) => voice)).toEqual({ kind: 'ok', value: EMPTY_VOICE });
    expect(existsSync(file(''))).toBe(false);
  });

  it.each(['../x', 'nul', '', NOBODYS])('knows no storyboard "%s"', async (bad) => {
    expect(await storyboards.storyboardFolder(bad)).toBeNull();
    expect(await voices.readVoice(bad)).toBeNull();
    expect(await voices.readVoiceView(bad)).toBeNull();
    expect(await voices.readRecordingSound(bad, 'r1')).toBeNull();
    expect(await voices.readRecordingWords(bad, 'r1')).toBeNull();
    expect(await voices.saveRecordingWords(bad, 'r1', words)).toBe(false);
    expect(await voices.changeVoice(bad, () => EMPTY_VOICE)).toEqual({ kind: 'missing' });
    expect(await voices.addRecording(bad, take, wav())).toEqual({ kind: 'missing' });
    expect(readdirSync(path.join(tmp, 'storyboards'))).toEqual([id]);
  });

  it.each(['../r1', 'r0', 'R1', 'r2'])('knows no recording "%s"', async (bad) => {
    await add();
    expect(await voices.readRecordingSound(id, bad)).toBeNull();
    expect(await voices.readRecordingWords(id, bad)).toBeNull();
    expect(await voices.saveRecordingWords(id, bad, words)).toBe(false);
    expect(filesNow()).toEqual(['r1.wav', 'voice.json']);
  });
});

describe('addRecording', () => {
  it('keeps the sound and works its length out; an id never comes back', async () => {
    const sound = wav(0.25);
    expect(await add(take, sound)).toBe('r1');
    expect(await add(generated)).toBe('r2');
    expect(await voices.readRecordingSound(id, 'r1')).toEqual(sound);
    expect((await voices.readVoice(id))?.recordings).toEqual([
      { ...take, id: 'r1', durationSeconds: 0.25 },
      { ...generated, id: 'r2', durationSeconds: 0.5 },
    ]);
    await voices.changeVoice(id, (voice) => withoutRecording(voice, 'r2'));
    expect(await add()).toBe('r3');
    expect(filesNow()).toEqual(['r1.wav', 'r3.wav', 'voice.json']);
  });

  it('gives two at once different ids', async () => {
    expect((await Promise.all([add(take, wav(0.25)), add(take, wav(0.5))])).sort()).toEqual(['r1', 'r2']);
    expect((await voices.readVoice(id))?.recordings.map(({ durationSeconds }) => durationSeconds)).toEqual([0.25, 0.5]);
  });

  it('refuses a sound that does not read or is too long, and a recording that is none', async () => {
    expect(await voices.addRecording(id, take, new Uint8Array([1, 2, 3]))).toEqual({ kind: 'invalid' });
    expect(await voices.addRecording(id, take, wav(901))).toEqual({ kind: 'invalid' });
    expect(await voices.addRecording(id, { source: 'generated', name: 'No text' }, wav())).toEqual({ kind: 'invalid' });
    expect(filesNow()).toEqual([]);
  });

  it('is full at the limit', async () => {
    await add();
    const recordings = Array.from({ length: MAX_RECORDINGS }, (_, index) => ({ ...take, id: `r${index + 1}`, durationSeconds: 0.5 }));
    await voices.changeVoice(id, (voice) => ({ ...voice, recordings, recordingsMade: MAX_RECORDINGS }));
    expect(await voices.addRecording(id, take, wav())).toEqual({ kind: 'full' });
    expect(filesNow()).toEqual(['r1.wav', 'voice.json']);
  });
});

describe('the words of a recording', () => {
  it('are saved and in the view, only for recordings that have them', async () => {
    await add();
    await add();
    expect(await voices.readRecordingWords(id, 'r1')).toBeNull();
    expect(await voices.saveRecordingWords(id, 'r1', words)).toBe(true);
    expect(await voices.readRecordingWords(id, 'r1')).toEqual(words);
    expect((await voices.readVoiceView(id))?.transcripts).toEqual({ r1: words.transcript });
  });

  it('are not saved for a recording that was deleted', async () => {
    await add();
    const deleted = voices.changeVoice(id, (voice) => withoutRecording(voice, 'r1'));
    expect(await voices.saveRecordingWords(id, 'r1', words)).toBe(false);
    await deleted;
    expect(filesNow()).toEqual(['voice.json']);
  });

  it.each(['{', '{"service":"x"}'])('count as none when the file is damaged: %s', async (text) => {
    await add();
    writeFileSync(file('r1.words.json'), text);
    expect(await voices.readRecordingWords(id, 'r1')).toBeNull();
    expect((await voices.readVoiceView(id))?.transcripts).toEqual({});
  });
});

describe('changeVoice', () => {
  it('refuses a part of an unknown recording and leaves the file', async () => {
    await add();
    const before = readFileSync(file('voice.json'));
    expect(await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-a': { own: [part('r9')] } }))).toEqual({ kind: 'invalid' });
    expect(readFileSync(file('voice.json'))).toEqual(before);
  });

  it('writes nothing for the same object', async () => {
    await add();
    const before = statSync(file('voice.json'), { bigint: true });
    expect((await voices.changeVoice(id, (voice) => withoutRecording(voice, 'r9'))).kind).toBe('ok');
    const after = statSync(file('voice.json'), { bigint: true });
    expect([after.ino, after.mtimeNs]).toEqual([before.ino, before.mtimeNs]);
  });

  it('removes every file of a recording that goes, also one that nothing names, and none of r10', async () => {
    await add();
    for (const name of ['r1.original.mov', 'r1.original.mp4.left-over', 'r10.wav', 'r10.words.json']) writeFileSync(file(name), 'x');
    await voices.changeVoice(id, (voice) => withoutRecording(voice, 'r1'));
    expect(filesNow()).toEqual(['r10.wav', 'r10.words.json', 'voice.json']);
  });

  it('removes the files of recordings that go, also of a generated one that was replaced', async () => {
    await add(generated);
    await voices.saveRecordingWords(id, 'r1', words);
    await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-a': { generated: [part('r1')] } }));
    await add(generated);
    await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-a': { generated: [part('r2')] } }));
    expect(filesNow()).toEqual(['r2.wav', 'voice.json']);

    await add();
    writeFileSync(file('r3.original.mov'), 'video');
    const named = (voice: StoryVoice): StoryVoice => ({ ...voice, recordings: voice.recordings.map((recording) => (recording.id === 'r3' ? { ...recording, originalFile: 'r3.original.mov' } : recording)) });
    await voices.changeVoice(id, named);
    expect(filesNow()).toEqual(['r2.wav', 'r3.original.mov', 'r3.wav', 'voice.json']);
    await voices.changeVoice(id, (voice) => withoutRecording(voice, 'r3'));
    expect(filesNow()).toEqual(['r2.wav', 'voice.json']);
  });

  it('leaves the storyboard untouched, and a change of the storyboard leaves the voice', async () => {
    const docFile = path.join(storyFolder(), 'storyboard.json');
    const doc = readFileSync(docFile);
    await add();
    await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-a': { own: [part('r1')] } }));
    expect(readFileSync(docFile)).toEqual(doc);

    const voice = readFileSync(file('voice.json'));
    const stored = await storyboards.readStoryboard(id);
    if (!stored) throw new Error('No storyboard');
    const { scenes, notes, approvals, settings } = stored;
    expect((await storyboards.updateStoryboard(id, { name: 'Another name', scenes, notes, approvals, settings })).kind).toBe('ok');
    expect(readFileSync(docFile)).not.toEqual(doc);
    expect(readFileSync(file('voice.json'))).toEqual(voice);
    expect(filesNow()).toEqual(['r1.wav', 'voice.json']);
  });
});

it.each(['{', '{"schema":2}'])('never takes a damaged voice for none: %s', async (text) => {
  await add();
  writeFileSync(file('voice.json'), text);
  await expect(voices.readVoice(id)).rejects.toThrow();
  await expect(voices.readVoiceView(id)).rejects.toThrow();
  await expect(voices.addRecording(id, take, wav())).rejects.toThrow();
  await expect(voices.changeVoice(id, () => EMPTY_VOICE)).rejects.toThrow();
  expect(readFileSync(file('voice.json'), 'utf8')).toBe(text);
  expect(filesNow()).toEqual(['r1.wav', 'voice.json']);
});
