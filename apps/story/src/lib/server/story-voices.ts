import { randomUUID } from 'node:crypto';
import { mkdir, open, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { transcriptSchema, type Transcript } from '@visual-flow/story-core';
import { z } from 'zod';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';
import { EMPTY_VOICE, MAX_ORIGINAL_BYTES, MAX_RECORDINGS, RECORDING_ID, storyVoiceSchema, type NewRecording, type OriginalExtension, type Recording, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import { MAX_RECORDING_SECONDS, readVoiceWav } from '@/lib/wav';
import { renameFile } from './files';
import { createQueue } from './queue';
import { retryStale, StaleStoryError, storiesInDatabase, voiceFolderOf, voiceStore, type VoiceStore } from './story-store';

/**
 * The voice of a storyboard (ADR-018): its document, the sound and words of each recording and, on a developer's machine,
 * the original files. Where they are kept is behind `voiceStore()` (ADR-022). All changes of one voice run one after the
 * other, in a queue of their own; a paid call never runs in it. A sound is kept before the document names it and removed
 * after it no longer does, so a crash leaves at most a sound nobody names.
 * Every id is checked before a store is asked; file names are made from ids, never from a name that was sent.
 */
const MAX_ID_TRIES = 10;

/** `missing`: no such storyboard or recording. `invalid`: the document would not be a voice, so nothing was written. */
export type VoiceWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'invalid' } | { kind: 'full' };

/** What `<r>.words.json` holds. */
export interface RecordingWordsFile {
  service: string;
  transcript: Transcript;
}

const wordsFileSchema: z.ZodType<RecordingWordsFile> = z.object({ service: z.string().min(1), transcript: transcriptSchema });

const queue = createQueue('visualstory.storyboard-voice-queues');

/** A change that another server overtook starts again. */
const inQueue = <T>(id: string, change: () => Promise<T>): Promise<T> => queue(id, () => retryStale(change));

/** Null for a bad id, and when there is no such storyboard. */
const storeOf = async (id: string): Promise<VoiceStore | null> => (STORYBOARD_ID.test(id) ? voiceStore(id) : null);

interface Held {
  voice: StoryVoice;
  /** Null: nothing is kept yet. */
  revision: number | null;
}

/** Throws when the document can't be read or is damaged: that is never "no voice". */
async function readDoc(store: VoiceStore): Promise<Held> {
  const held = await store.read();
  return held === null ? { voice: EMPTY_VOICE, revision: null } : { voice: storyVoiceSchema.parse(held.document), revision: held.revision };
}

/** The store that has this recording; null when the storyboard or the recording is not there. */
async function storeOfRecording(id: string, recordingId: string): Promise<VoiceStore | null> {
  if (!RECORDING_ID.test(recordingId)) return null;
  const store = await storeOf(id);
  if (store === null) return null;
  return (await readDoc(store)).voice.recordings.some((recording) => recording.id === recordingId) ? store : null;
}

/** The saved words; null when there are none or they are damaged. Words that cannot be read now throw: they are there. */
async function readWords(store: VoiceStore, recordingId: string): Promise<RecordingWordsFile | null> {
  return wordsFileSchema.safeParse((await store.readWords([recordingId])).get(recordingId)).data ?? null;
}

export async function readVoice(id: string): Promise<StoryVoice | null> {
  const store = await storeOf(id);
  return store === null ? null : (await readDoc(store)).voice;
}

/** The voice with the words of all recordings that are transcribed. */
export async function readVoiceView(id: string): Promise<VoiceView | null> {
  const store = await storeOf(id);
  if (store === null) return null;
  const { voice } = await readDoc(store);
  const words = await store.readWords(voice.recordings.map((recording) => recording.id));
  const transcripts: Record<string, Transcript> = {};
  for (const recording of voice.recordings) {
    const read = wordsFileSchema.safeParse(words.get(recording.id));
    if (read.success) transcripts[recording.id] = read.data.transcript;
  }
  return { voice, transcripts };
}

/** Changes the document; the same object back writes nothing. What was kept of recordings that are gone goes too. */
export function changeVoice(id: string, change: (voice: StoryVoice) => StoryVoice): Promise<VoiceWrite<StoryVoice>> {
  return inQueue(id, async () => {
    const store = await storeOf(id);
    if (store === null) return { kind: 'missing' };
    const { voice: before, revision } = await readDoc(store);
    const after = change(before);
    if (after === before) return { kind: 'ok', value: before };
    const checked = storyVoiceSchema.safeParse(after);
    if (!checked.success) return { kind: 'invalid' };
    await store.save(checked.data, revision);
    const kept = new Set(checked.data.recordings.map((recording) => recording.id));
    await store.remove(before.recordings.flatMap((recording) => (kept.has(recording.id) ? [] : [recording.id])));
    return { kind: 'ok', value: checked.data };
  });
}

/** Adds a recording at the end. Its length is read from the sound; a sound that does not read is 'invalid'. */
export function addRecording(id: string, recording: NewRecording, sound: Uint8Array): Promise<VoiceWrite<{ voice: StoryVoice; recordingId: string }>> {
  return inQueue(id, async () => {
    const store = await storeOf(id);
    if (store === null) return { kind: 'missing' };
    const { voice: before, revision } = await readDoc(store);
    if (before.recordings.length >= MAX_RECORDINGS) return { kind: 'full' };
    const read = readVoiceWav(sound, MAX_RECORDING_SECONDS);
    if (!read.ok) return { kind: 'invalid' };
    // Another server can have kept a sound under the next id a moment ago, or before it died: then the one after it is free.
    for (let recordingsMade = before.recordingsMade + 1; recordingsMade <= before.recordingsMade + MAX_ID_TRIES; recordingsMade += 1) {
      const recordingId = `r${recordingsMade}`;
      const added: Recording = { ...recording, id: recordingId, durationSeconds: read.sound.durationSeconds };
      const checked = storyVoiceSchema.safeParse({ ...before, recordings: [...before.recordings, added], recordingsMade });
      if (!checked.success) return { kind: 'invalid' };
      if (!(await store.saveSound(recordingId, sound))) continue;
      try {
        await store.save(checked.data, revision);
      } catch (error) {
        // The sound is this change's own, so it goes before the change starts again.
        if (error instanceof StaleStoryError) await store.remove([recordingId]);
        throw error;
      }
      return { kind: 'ok', value: { voice: checked.data, recordingId } };
    }
    throw new Error('No free recording id');
  });
}

/** The WAV of a recording. */
export const readRecordingSound = async (id: string, recordingId: string): Promise<Uint8Array | null> => (await storeOfRecording(id, recordingId))?.readSound(recordingId) ?? null;

export async function readRecordingWords(id: string, recordingId: string): Promise<RecordingWordsFile | null> {
  const store = await storeOfRecording(id, recordingId);
  return store === null ? null : readWords(store, recordingId);
}

/** False when the recording is no longer there. A sound never changes and an id never comes back, so words cannot end up beside another sound. */
export function saveRecordingWords(id: string, recordingId: string, words: RecordingWordsFile): Promise<boolean> {
  return inQueue(id, async () => {
    const store = await storeOfRecording(id, recordingId);
    if (store === null) return false;
    await store.saveWords(recordingId, wordsFileSchema.parse(words));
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
    const store = await storeOf(id);
    if (store === null) return { kind: 'missing' };
    const folder = voiceFolderOf(id);
    const { voice: before, revision } = await readDoc(store);
    const after = withOriginal(before, recordingId, originalFile);
    if (after.kind !== 'ok') return after;
    await renameFile(draft, path.join(folder, originalFile));
    const replaced = before.recordings.find((recording) => recording.id === recordingId)?.originalFile;
    if (replaced === originalFile) return after;
    await store.save(after.value, revision);
    if (replaced !== undefined) await rm(path.join(folder, replaced), { force: true }).catch(() => undefined);
    return after;
  });
}

/**
 * Keeps the file a recording was made from, as it came. It can be gigabytes, so it is written piece by piece and outside
 * the queue: other changes go on meanwhile. What would be refused anyway is refused before the first piece is read.
 * Only where stories are files: a hosted site keeps the sound of a recording, not the file it came from ('invalid').
 */
export async function saveOriginal(
  id: string,
  recordingId: string,
  extension: OriginalExtension,
  source: AsyncIterable<Uint8Array>,
  maxBytes: number = MAX_ORIGINAL_BYTES,
): Promise<VoiceWrite<StoryVoice> | { kind: 'too-large' }> {
  if (storiesInDatabase()) return { kind: 'invalid' };
  const store = await storeOf(id);
  if (store === null) return { kind: 'missing' };
  const folder = voiceFolderOf(id);
  const originalFile = `${recordingId}.original.${extension}`;
  const possible = withOriginal((await readDoc(store)).voice, recordingId, originalFile);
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
