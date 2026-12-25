'use client';

import { useEffect, useRef, useState } from 'react';
import { soundOfFile, type OriginalFile, type SavableSound } from '@/components/voice/file-sound';
import { createLimiter } from '@/lib/limiter';
import type { Recording } from '@/lib/story-voice';
import { FILES_AT_ONCE, WORDS_AT_ONCE, tooManyItem, waitingItem, wholePercent, withItem, type AddItem, type RecordingBatch } from './adding';
import { addOwnRecording, findRecordingWords, keepsOriginals } from './voice-api';

export interface SavedOriginal {
  recordingId: string;
  original: OriginalFile;
}

export interface Adding {
  items: readonly AddItem[];
  batch: RecordingBatch | null;
  /** A sound of the batch is saved, and its original file is only in the page until `onSaved`. */
  hasWaitingOriginals: boolean;
  addFiles(files: readonly File[]): void;
  /** A sound from the microphone; `sceneIds`: what was to be read, null: any scene. */
  addSound(sound: SavableSound, sceneIds: readonly string[] | null): void;
  /** Looks for the words of a recording that has none. */
  findWords(recording: Pick<Recording, 'id' | 'name'>): void;
  /** Asks again which scenes a recording with words voices. */
  chooseScenes(recordingId: string): void;
  retry(key: number): void;
  hide(key: number): void;
  endBatch(): void;
}

export interface AddingOptions {
  storyboardId: string;
  /** Reads the voice again. */
  refresh: () => Promise<void>;
  /** The originals of the sounds that were saved, after the words were looked for. */
  onSaved: (originals: readonly SavedOriginal[]) => void;
}

/** A sound of a batch, and from where it starts: a file is read, a sound is saved, a recording needs only its words. */
interface AddJob {
  key: number;
  from: { file: File } | { sound: SavableSound } | { recordingId: string };
}

/** What the jobs of a batch work with. */
interface Way {
  storyboardId: string;
  /** Sounds that are read and not saved, by the key of the item: *Try again* saves them without reading the file again. */
  sounds: Map<number, SavableSound>;
  /** The page was left: nothing more is started. */
  isLeft: () => boolean;
  change: (key: number, change: Partial<AddItem>) => void;
  /** An original file waits for the end of the batch. */
  onOriginal: () => void;
}

interface BatchResult {
  recordingIds: string[];
  originals: SavedOriginal[];
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'The sound could not be added.');

const fail = (way: Way, key: number, error: unknown, canRetry: boolean): void => way.change(key, { stage: 'failed', message: messageOf(error), canRetry });

/** The sound of a job, read from its file when it has one; null: it failed. */
async function readSound(way: Way, { key, from }: AddJob): Promise<SavableSound | null> {
  if ('sound' in from) return from.sound;
  if (!('file' in from)) return null;
  way.change(key, { stage: 'reading' });
  try {
    return await soundOfFile(from.file, (share) => way.change(key, { progress: wholePercent(share) }));
  } catch (error) {
    fail(way, key, error, false);
    return null;
  }
}

/** The id of the saved recording; null: it failed. */
async function saveSound(way: Way, key: number, sound: SavableSound): Promise<string | null> {
  way.sounds.set(key, sound);
  way.change(key, { stage: 'saving' });
  try {
    const recordingId = await addOwnRecording(way.storyboardId, sound);
    way.sounds.delete(key);
    way.change(key, { stage: 'waiting', recordingId });
    return recordingId;
  } catch (error) {
    fail(way, key, error, true);
    return null;
  }
}

/** The recording when its words are there; null: it failed. */
async function lookForWords(way: Way, key: number, recordingId: string): Promise<string | null> {
  if (way.isLeft()) return null;
  way.change(key, { stage: 'finding-words' });
  try {
    await findRecordingWords(way.storyboardId, recordingId);
    way.change(key, { stage: 'done' });
    return recordingId;
  } catch (error) {
    fail(way, key, error, true);
    return null;
  }
}

/** Reads and saves one after the other, so that the recordings have the order of the jobs; words are looked for meanwhile. */
async function doJobs(way: Way, jobs: readonly AddJob[]): Promise<BatchResult> {
  const inTurn = createLimiter(WORDS_AT_ONCE);
  const originals: SavedOriginal[] = [];
  const words: Promise<string | null>[] = [];
  for (const job of jobs) {
    if (way.isLeft()) break;
    let recordingId = 'recordingId' in job.from ? job.from.recordingId : null;
    if (recordingId === null) {
      const sound = await readSound(way, job);
      if (sound === null || way.isLeft()) continue;
      recordingId = await saveSound(way, job.key, sound);
      if (recordingId !== null && sound.original !== null && keepsOriginals()) {
        originals.push({ recordingId, original: sound.original });
        way.onOriginal();
      }
    }
    const saved = recordingId;
    if (saved !== null) words.push(inTurn(() => lookForWords(way, job.key, saved)));
  }
  const found = await Promise.all(words);
  return { recordingIds: found.filter((id) => id !== null), originals };
}

/** The items; `now` is what they are also before the next drawing. After unmount nothing is set. */
function useAddItems() {
  const [items, setItems] = useState<readonly AddItem[]>([]);
  const now = useRef(items);
  const isLeft = useRef(false);
  useEffect(() => {
    isLeft.current = false;
    return () => {
      isLeft.current = true;
    };
  }, []);
  const show = (next: readonly AddItem[]): void => {
    if (isLeft.current || next === now.current) return;
    now.current = next;
    setItems(next);
  };
  return { items, now, isLeft, show };
}

type AddItems = ReturnType<typeof useAddItems>;

/** The batch; `current` is what it is also before the next drawing. `start` is only called while there is none. */
function useBatch(options: AddingOptions, { now, isLeft, show }: AddItems) {
  const [batch, setBatch] = useState<RecordingBatch | null>(null);
  const [hasWaitingOriginals, setHasWaitingOriginals] = useState(false);
  const current = useRef(batch);
  const latest = useRef(options);
  latest.current = options;
  const sounds = useRef(new Map<number, SavableSound>());

  const showBatch = (next: RecordingBatch | null): void => {
    current.current = next;
    setBatch(next);
  };

  const start = async (jobs: readonly AddJob[], sceneIds: readonly string[] | null): Promise<void> => {
    showBatch({ sceneIds, recordingIds: null });
    const way: Way = { storyboardId: options.storyboardId, sounds: sounds.current, isLeft: () => isLeft.current, change: (key, change) => show(withItem(now.current, key, change)), onOriginal: () => {
      if (!isLeft.current) setHasWaitingOriginals(true);
    } };
    const { recordingIds, originals } = await doJobs(way, jobs);
    if (isLeft.current) return;
    // A voice that cannot be read says so itself; the batch ends all the same.
    await latest.current.refresh().catch(() => undefined);
    if (isLeft.current) return;
    show(now.current.filter(({ stage }) => stage !== 'done'));
    showBatch(recordingIds.length === 0 ? null : { sceneIds, recordingIds });
    // In one drawing with what `onSaved` shows, so the page asks without a gap before it is closed.
    if (originals.length > 0) latest.current.onSaved(originals);
    setHasWaitingOriginals(false);
  };

  return { batch, hasWaitingOriginals, current, showBatch, sounds, start };
}

/** The ways a batch starts: with files, a sound, or a recording that has no words. While there is a batch they do nothing. */
function useStarts({ now, show }: AddItems, { current, sounds, start }: Pick<ReturnType<typeof useBatch>, 'current' | 'sounds' | 'start'>): Pick<Adding, 'addFiles' | 'addSound' | 'retry' | 'findWords'> {
  const lastKey = useRef(0);
  const newKey = (): number => (lastKey.current += 1);

  const addFiles = (files: readonly File[]): void => {
    if (current.current !== null || files.length === 0) return;
    if (files.length > FILES_AT_ONCE) return show([...now.current, tooManyItem(newKey())]);
    const jobs = files.map((file) => ({ key: newKey(), from: { file } }));
    show([...now.current, ...jobs.map(({ key, from }) => waitingItem({ key, name: from.file.name }))]);
    void start(jobs, null);
  };

  const addSound = (sound: SavableSound, sceneIds: readonly string[] | null): void => {
    if (current.current !== null) return;
    const key = newKey();
    show([...now.current, waitingItem({ key, name: sound.recording.name, sceneIds, isTake: true })]);
    void start([{ key, from: { sound } }], sceneIds);
  };

  const retry = (key: number): void => {
    const item = now.current.find((one) => one.key === key);
    if (current.current !== null || item === undefined || !item.canRetry) return;
    const { name, recordingId, sceneIds, isTake } = item;
    const sound = sounds.current.get(key);
    const from = recordingId !== null ? { recordingId } : sound === undefined ? null : { sound };
    if (from === null) return;
    show(withItem(now.current, key, waitingItem({ key, name, recordingId, sceneIds, isTake })));
    void start([{ key, from }], sceneIds);
  };

  const findWords = ({ id, name }: Pick<Recording, 'id' | 'name'>): void => {
    if (current.current !== null) return;
    const failed = now.current.find(({ recordingId }) => recordingId === id);
    // Its line is there already, with the scenes it was recorded for.
    if (failed !== undefined) return retry(failed.key);
    const key = newKey();
    show([...now.current, waitingItem({ key, name, recordingId: id })]);
    void start([{ key, from: { recordingId: id } }], null);
  };

  return { addFiles, addSound, retry, findWords };
}

/** From sounds to recordings with words, one batch at a time: while there is one, nothing else starts. */
export function useAdding(options: AddingOptions): Adding {
  const shown = useAddItems();
  const { items, now, show } = shown;
  const { batch, hasWaitingOriginals, current, showBatch, sounds, start } = useBatch(options, shown);
  const starts = useStarts(shown, { current, sounds, start });

  const chooseScenes = (recordingId: string): void => {
    if (current.current === null) showBatch({ sceneIds: null, recordingIds: [recordingId] });
  };

  const hide = (key: number): void => {
    if (now.current.find((item) => item.key === key)?.stage !== 'failed') return;
    sounds.current.delete(key);
    show(now.current.filter((item) => item.key !== key));
  };

  /** Only the question ends: what is under way goes on. */
  const endBatch = (): void => {
    if (current.current?.recordingIds != null) showBatch(null);
  };

  return { items, batch, hasWaitingOriginals, ...starts, chooseScenes, hide, endBatch };
}
