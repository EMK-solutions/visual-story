import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { transcriptSchema, type Transcript } from '@visual-flow/story-core';
import { z } from 'zod';
import { EMPTY_VOICE, MAX_RECORDINGS, RECORDING_ID, storyVoiceSchema, type NewRecording, type OriginalExtension, type Recording, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import { MAX_RECORDING_SECONDS, readVoiceWav } from '@/lib/wav';
import { hasCode, jsonText, readText, renameFile, writeFileAtomic } from './files';
import { createQueue } from './queue';
import { storyboardFolder } from './storyboards';

/**
 * The voice of a storyboard as files, in `apps/story/storyboards/<id>/voice/` (ADR-018): `voice.json` (the document) and,
 * per recording, `<r>.wav`, `<r>.words.json` and `<r>.original.<extension>`. All changes of one voice run one after the
 * other, in a queue of their own; a paid call never runs in it. A file is written before the document names it and
 * removed after it no longer does, so a crash leaves at most a file nobody names.
 * Every id is checked before a path is joined; file names are made from ids, never from a name that was sent.
 */
const VOICE_FOLDER = 'voice';
const DOC_FILE = 'voice.json';
/** The largest file an author may give as the original of a recording. */
export const MAX_ORIGINAL_BYTES = 4 * 1024 ** 3;

/** `missing`: no such storyboard or recording. `invalid`: the document would not be a voice, so nothing was written. */
export type VoiceWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'invalid' } | { kind: 'full' };

/** What `<r>.words.json` holds. */
export interface RecordingWordsFile {
  service: string;
  transcript: Transcript;
}

const wordsFileSchema: z.ZodType<RecordingWordsFile> = z.object({ service: z.string().min(1), transcript: transcriptSchema });

const inQueue = createQueue('visualstory.storyboard-voice-queues');

const soundFile = (recordingId: string): string => `${recordingId}.wav`;
const wordsFile = (recordingId: string): string => `${recordingId}.words.json`;

/** The folder of a storyboard's voice, which may not be there yet; null when there is no such storyboard. */
async function voiceFolder(id: string): Promise<string | null> {
  const folder = await storyboardFolder(id);
  return folder === null ? null : path.join(folder, VOICE_FOLDER);
}

/** Throws when the document can't be read or is damaged: that is never "no voice". */
async function readDoc(folder: string): Promise<StoryVoice> {
  const text = await readText(path.join(folder, DOC_FILE));
  return text === null ? EMPTY_VOICE : storyVoiceSchema.parse(JSON.parse(text));
}

async function writeDoc(folder: string, voice: StoryVoice): Promise<void> {
  await mkdir(folder, { recursive: true });
  await writeFileAtomic(path.join(folder, DOC_FILE), jsonText(voice));
}

/** The folder that holds the files of a recording; null when the storyboard or the recording is not there. */
async function folderOfRecording(id: string, recordingId: string): Promise<string | null> {
  if (!RECORDING_ID.test(recordingId)) return null;
  const folder = await voiceFolder(id);
  if (folder === null) return null;
  return (await readDoc(folder)).recordings.some((recording) => recording.id === recordingId) ? folder : null;
}

/** The saved words; null when there are none or the file is damaged. A file that is held by another program throws: the words are there. */
async function readWords(folder: string, recordingId: string): Promise<RecordingWordsFile | null> {
  const text = await readText(path.join(folder, wordsFile(recordingId)));
  if (text === null) return null;
  try {
    return wordsFileSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Everything named `<id>.…`, also what a crash left there. A file that cannot be removed stays; nothing names it any more. */
async function removeFiles(folder: string, recordings: readonly Recording[]): Promise<void> {
  if (recordings.length === 0) return;
  const files = await readdir(folder).catch((): string[] => []);
  const names = files.filter((name) => recordings.some(({ id }) => name.startsWith(`${id}.`)));
  await Promise.all(names.map((name) => rm(path.join(folder, name), { force: true }).catch(() => undefined)));
}

export async function readVoice(id: string): Promise<StoryVoice | null> {
  const folder = await voiceFolder(id);
  return folder === null ? null : readDoc(folder);
}

/** The voice with the words of all recordings that are transcribed. */
export async function readVoiceView(id: string): Promise<VoiceView | null> {
  const folder = await voiceFolder(id);
  if (folder === null) return null;
  const voice = await readDoc(folder);
  const words = await Promise.all(voice.recordings.map(async (recording) => [recording.id, (await readWords(folder, recording.id))?.transcript] as const));
  const transcripts = Object.fromEntries(words.filter((entry): entry is [string, Transcript] => entry[1] !== undefined));
  return { voice, transcripts };
}

/** Changes the document; the same object back writes nothing. The files of recordings that are gone go too. */
export function changeVoice(id: string, change: (voice: StoryVoice) => StoryVoice): Promise<VoiceWrite<StoryVoice>> {
  return inQueue(id, async () => {
    const folder = await voiceFolder(id);
    if (folder === null) return { kind: 'missing' };
    const before = await readDoc(folder);
    const after = change(before);
    if (after === before) return { kind: 'ok', value: before };
    const checked = storyVoiceSchema.safeParse(after);
    if (!checked.success) return { kind: 'invalid' };
    await writeDoc(folder, checked.data);
    const kept = new Set(checked.data.recordings.map((recording) => recording.id));
    await removeFiles(folder, before.recordings.filter((recording) => !kept.has(recording.id)));
    return { kind: 'ok', value: checked.data };
  });
}

/** Adds a recording at the end. Its length is read from the sound; a sound that does not read is 'invalid'. */
export function addRecording(id: string, recording: NewRecording, sound: Uint8Array): Promise<VoiceWrite<{ voice: StoryVoice; recordingId: string }>> {
  return inQueue(id, async () => {
    const folder = await voiceFolder(id);
    if (folder === null) return { kind: 'missing' };
    const before = await readDoc(folder);
    if (before.recordings.length >= MAX_RECORDINGS) return { kind: 'full' };
    const read = readVoiceWav(sound, MAX_RECORDING_SECONDS);
    if (!read.ok) return { kind: 'invalid' };
    const recordingsMade = before.recordingsMade + 1;
    const recordingId = `r${recordingsMade}`;
    const added: Recording = { ...recording, id: recordingId, durationSeconds: read.sound.durationSeconds };
    const checked = storyVoiceSchema.safeParse({ ...before, recordings: [...before.recordings, added], recordingsMade });
    if (!checked.success) return { kind: 'invalid' };
    await mkdir(folder, { recursive: true });
    await writeFileAtomic(path.join(folder, soundFile(recordingId)), sound);
    await writeDoc(folder, checked.data);
    return { kind: 'ok', value: { voice: checked.data, recordingId } };
  });
}

/** The WAV of a recording. */
export async function readRecordingSound(id: string, recordingId: string): Promise<Uint8Array | null> {
  const folder = await folderOfRecording(id, recordingId);
  if (folder === null) return null;
  try {
    return new Uint8Array(await readFile(path.join(folder, soundFile(recordingId))));
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return null;
    throw error;
  }
}

export async function readRecordingWords(id: string, recordingId: string): Promise<RecordingWordsFile | null> {
  const folder = await folderOfRecording(id, recordingId);
  return folder === null ? null : readWords(folder, recordingId);
}

/** False when the recording is no longer there. A sound never changes and an id never comes back, so words cannot end up beside another sound. */
export function saveRecordingWords(id: string, recordingId: string, words: RecordingWordsFile): Promise<boolean> {
  return inQueue(id, async () => {
    const folder = await folderOfRecording(id, recordingId);
    if (folder === null) return false;
    await writeFileAtomic(path.join(folder, wordsFile(recordingId)), jsonText(wordsFileSchema.parse(words)));
    return true;
  });
}

class TooLargeError extends Error {}

/** The same pieces; throws as soon as there are more bytes than allowed. */
async function* atMost(source: AsyncIterable<Uint8Array>, maxBytes: number): AsyncGenerator<Uint8Array> {
  let bytes = 0;
  for await (const piece of source) {
    bytes += piece.byteLength;
    if (bytes > maxBytes) throw new TooLargeError();
    yield piece;
  }
}

/** Writes a new file piece by piece. The file is closed when this settles, also after an error, so it can be renamed or removed. */
async function writePieces(file: string, pieces: AsyncIterable<Uint8Array>): Promise<void> {
  const handle = await open(file, 'wx');
  try {
    await pipeline(pieces, handle.createWriteStream());
  } finally {
    await handle.close();
  }
}

/** The voice in which a recording names its original file. A generated recording has none: 'invalid'. */
function withOriginal(voice: StoryVoice, recordingId: string, originalFile: string): VoiceWrite<StoryVoice> {
  const recording = voice.recordings.find(({ id }) => id === recordingId);
  if (recording === undefined) return { kind: 'missing' };
  if (recording.source === 'generated') return { kind: 'invalid' };
  const recordings = voice.recordings.map((one) => (one === recording ? { ...one, originalFile } : one));
  const checked = storyVoiceSchema.safeParse({ ...voice, recordings });
  return checked.success ? { kind: 'ok', value: checked.data } : { kind: 'invalid' };
}

/** Puts a file that is written completely in its place, as the original of a recording that is still there. */
function placeOriginal(id: string, recordingId: string, originalFile: string, draft: string): Promise<VoiceWrite<StoryVoice>> {
  return inQueue(id, async () => {
    const folder = await voiceFolder(id);
    if (folder === null) return { kind: 'missing' };
    const before = await readDoc(folder);
    const after = withOriginal(before, recordingId, originalFile);
    if (after.kind !== 'ok') return after;
    await renameFile(draft, path.join(folder, originalFile));
    const replaced = before.recordings.find((recording) => recording.id === recordingId)?.originalFile;
    if (replaced === originalFile) return after;
    await writeDoc(folder, after.value);
    if (replaced !== undefined) await rm(path.join(folder, replaced), { force: true }).catch(() => undefined);
    return after;
  });
}

/**
 * Keeps the file a recording was made from, as it came. It can be gigabytes, so it is written piece by piece and outside
 * the queue: other changes go on meanwhile. What would be refused anyway is refused before the first piece is read.
 */
export async function saveOriginal(
  id: string,
  recordingId: string,
  extension: OriginalExtension,
  source: AsyncIterable<Uint8Array>,
  maxBytes: number = MAX_ORIGINAL_BYTES,
): Promise<VoiceWrite<StoryVoice> | { kind: 'too-large' }> {
  const folder = await voiceFolder(id);
  if (folder === null) return { kind: 'missing' };
  const originalFile = `${recordingId}.original.${extension}`;
  const possible = withOriginal(await readDoc(folder), recordingId, originalFile);
  if (possible.kind !== 'ok') return possible;
  const draft = path.join(folder, `${originalFile}.${randomUUID()}.tmp`);
  try {
    await writePieces(draft, atMost(source, maxBytes));
    return await placeOriginal(id, recordingId, originalFile, draft);
  } catch (error) {
    if (error instanceof TooLargeError) return { kind: 'too-large' };
    throw error;
  } finally {
    await rm(draft, { force: true }).catch(() => undefined);
  }
}
