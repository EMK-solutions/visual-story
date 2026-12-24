'use client';

import { useEffect, useRef, useState } from 'react';
import type { OriginalFile, SavableSound } from '@/components/voice/file-sound';
import type { EndReason, RecordedSound } from '@/components/voice/recording';
import { useRecorder, type Recorder } from '@/components/voice/use-recorder';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';
import type { AddItem } from './adding';
import { recordedExtension } from './recording-file';
import { NO_TAKES, otherTake, shownTake, withNewTake, withOtherShown, withoutShown, withoutUsed, type OtherTake, type Take, type Takes } from './takes';
import { useAdding, type Adding } from './use-adding';
import { useOriginals, type Originals } from './use-originals';
import { deleteRecording } from './voice-api';

export interface RecordingsState extends Omit<Adding, 'addSound' | 'hasWaitingOriginals'>, Pick<Originals, 'originals'> {
  /** The microphone. It belongs to the workspace, so a take is not lost when the author goes to another scene or step. */
  recorder: Pick<Recorder, 'state' | 'problem' | 'stop' | 'clearProblem'>;
  /** The scenes chosen at the last `record`; null: none, the author speaks freely. */
  recordedScenes: readonly string[] | null;
  /** Starts the microphone. Nothing while it is on, or a take is prepared, or one or its file waits: then only `recordAgain` starts it. */
  record(sceneIds: readonly string[] | null): void;
  /** Records what waits once more, for the same scenes. The take that waits stays beside the new one. Nothing while two are kept: one is thrown away first. */
  recordAgain(): void;
  /** The take that is shown. */
  take: Take | null;
  /** The take behind it, which is not lost either. */
  otherTake: OtherTake | null;
  showOtherTake(): void;
  /** Why the earlier take is shown and not the new one. */
  takeNotice: string | null;
  /** What the browser recorded when no sound could be made of it, the oldest first. Each keeps the scenes it was recorded for. */
  unprepared: readonly Blob[];
  /** Those of `unprepared` that the author has saved on the computer. They stay on the page, and are neither unsaved nor in the way of *Record*. */
  savedFiles: readonly Blob[];
  noteFileSaved(file: Blob): void;
  /** Tries again to make the sound of one of `unprepared`: then it is a new take. Nothing while two takes are kept. */
  prepareAgain(file: Blob): void;
  dropUnprepared(file: Blob): void;
  /** Saves the shown take, looks for its words and drops the other one. Nothing while there is a batch: both stay. */
  useTake(): void;
  /** Throws the shown take away; then the other one is shown. */
  dropTake(): void;
  retryOriginal(recordingId: string): void;
  /** Deletes a recording with its files and its parts. */
  remove(recordingId: string): Promise<void>;
  /** Why the last deletion failed. */
  message: string | null;
  /** Something would be lost with the page: the microphone is on, a take or a file of one that is not saved, a sound on its way or whose saving failed, an original that waits or is on its way. */
  hasUnsaved: boolean;
}

export interface RecordingsOptions {
  storyboardId: string;
  /** Reads the voice again. */
  refresh: () => Promise<void>;
}

/** Asked before the open storyboard is left while `hasUnsaved`. */
export const LEAVE_QUESTION = 'Some sound is not saved yet and would be lost. Leave anyway?';

const TAKE_NAME = 'Microphone';
const UNPREPARED = 'The recording could not be prepared. Its file is kept.';

/** A recording waits for the author on the page to record. One whose file the author has saved does not. */
export const hasWaiting = ({ take, unprepared, savedFiles }: Pick<RecordingsState, 'take' | 'unprepared' | 'savedFiles'>): boolean =>
  take !== null || unprepared.some((file) => !savedFiles.includes(file));

/** Null for a type the server does not keep. */
function originalOf(blob: Blob | undefined): OriginalFile | null {
  const extension = blob && recordedExtension(blob);
  return blob === undefined || extension === undefined ? null : { blob, extension };
}

const savableTake = ({ wav, original }: RecordedSound): SavableSound => ({ wav, recording: { source: 'microphone', name: TAKE_NAME }, original: originalOf(original) });

const isUnsavedItem = ({ recordingId, stage, canRetry }: AddItem): boolean => recordingId === null && (stage !== 'failed' || canRetry);

/** The browser asks before the page is closed. */
function useCloseQuestion(isAsking: boolean): void {
  useEffect(() => {
    if (!isAsking) return;
    const ask = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [isAsking]);
}

/** A state that is known also before the next drawing. */
interface Latest<T> {
  value: T;
  latest: () => T;
  change: (next: T) => void;
}

function useLatest<T>(first: T): Latest<T> {
  const [value, setValue] = useState(first);
  const now = useRef(value);
  const change = (next: T): void => {
    now.current = next;
    setValue(next);
  };
  return { value, latest: () => now.current, change };
}

/** What the page knows of the files no sound could be made of: which the author has saved, and the scenes each was recorded for. */
function useFileNotes(files: readonly Blob[], scenesNow: () => readonly string[] | null) {
  const { value: savedFiles, latest, change } = useLatest<readonly Blob[]>([]);
  const scenes = useRef(new WeakMap<Blob, readonly string[] | null>());
  useEffect(() => {
    files.filter((file) => !scenes.current.has(file)).forEach((file) => scenes.current.set(file, scenesNow()));
  });
  return {
    savedFiles,
    savedNow: latest,
    noteFileSaved: (file: Blob) => change([...latest(), file]),
    scenesOf: (file: Blob | undefined) => (file === undefined ? null : (scenes.current.get(file) ?? null)),
  };
}

/** What starts the microphone or the preparing of a file; `scenes`: what is read. */
function useStarts(recorder: Recorder, { latest, change }: Pick<Latest<Takes>, 'latest' | 'change'>, scenes: Latest<readonly string[] | null>) {
  const isIdle = recorder.state.kind === 'idle';
  const { savedFiles, savedNow, noteFileSaved, scenesOf } = useFileNotes(recorder.files, scenes.latest);
  const isWaiting = (): boolean => hasWaiting({ take: shownTake(latest()), unprepared: recorder.files, savedFiles: savedNow() });
  /** A third take would push one out. */
  const isFull = (): boolean => otherTake(latest()) !== null;

  const record = (sceneIds: readonly string[] | null): void => {
    if (!isIdle || isWaiting()) return;
    scenes.change(sceneIds);
    void recorder.start();
  };

  const recordAgain = (): void => {
    if (!isIdle || !isWaiting() || isFull()) return;
    const waiting = shownTake(latest());
    scenes.change(waiting === null ? scenesOf(recorder.files.at(-1)) : waiting.sceneIds);
    change({ ...latest(), notice: null });
    void recorder.start();
  };

  const prepareAgain = (file: Blob): void => {
    if (!isIdle || isFull()) return;
    scenes.change(scenesOf(file));
    recorder.prepareFile(file);
  };

  return { record, recordAgain, prepareAgain, savedFiles, noteFileSaved };
}

/** The microphone and the takes it leaves, with the scenes that were to be read. */
function useTakes() {
  const { value: takes, latest, change } = useLatest<Takes>(NO_TAKES);
  const scenes = useLatest<readonly string[] | null>([]);
  const onRecorded = (sound: RecordedSound, endedBy: EndReason | null): void => {
    const next = withNewTake(latest(), { sound, sceneIds: scenes.latest() }, endedBy);
    // The notice says it already.
    if (next.notice !== null) recorder.clearProblem();
    change(next);
  };
  const recorder = useRecorder(onRecorded, MAX_RECORDING_SECONDS, UNPREPARED);
  const starts = useStarts(recorder, { latest, change }, scenes);

  /** What was said about the shown take is over. */
  const decide = (next: Takes): void => {
    recorder.clearProblem();
    change(next);
  };

  return {
    recorder,
    recordedScenes: scenes.value,
    ...starts,
    take: shownTake(takes),
    otherTake: otherTake(takes),
    takeNotice: takes.notice,
    showOtherTake: () => decide(withOtherShown(latest())),
    dropTake: () => decide(withoutShown(latest())),
    dropUsed: () => decide(withoutUsed(latest())),
    latestTake: () => shownTake(latest()),
  };
}

/** The author's own recordings of the open storyboard: recording, adding, deleting. It lives with the workspace, so all of it goes on in another scene or step. */
export function useRecordings({ storyboardId, refresh }: RecordingsOptions): RecordingsState {
  const { originals, keep, retry: retryOriginal, forget } = useOriginals({ storyboardId, refresh });
  const { addSound, hasWaitingOriginals, ...adding } = useAdding({ storyboardId, refresh, onSaved: keep });
  const { recorder, latestTake, dropUsed, ...takes } = useTakes();
  const unprepared = recorder.files;
  const [message, setMessage] = useState<string | null>(null);
  const latestItems = useRef(adding.items);
  latestItems.current = adding.items;

  const hasUnsaved =
    recorder.state.kind !== 'idle' || hasWaiting({ ...takes, unprepared }) || adding.items.some(isUnsavedItem) || hasWaitingOriginals || Object.values(originals).some(({ status }) => status === 'sending');
  useCloseQuestion(hasUnsaved);

  const saveTake = (): void => {
    const waiting = latestTake();
    if (waiting === null || adding.batch !== null) return;
    addSound(savableTake(waiting.sound), waiting.sceneIds);
    dropUsed();
  };

  const remove = async (recordingId: string): Promise<void> => {
    setMessage(null);
    try {
      await deleteRecording(storyboardId, recordingId);
      forget(recordingId);
      // Its line would offer to look for the words of a recording that is gone.
      latestItems.current.filter((item) => item.recordingId === recordingId).forEach(({ key }) => adding.hide(key));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The recording could not be deleted.');
    }
    // Also after a failure: another tab may have changed the voice.
    await refresh();
  };

  return { ...adding, ...takes, recorder, unprepared, dropUnprepared: recorder.dropFile, useTake: saveTake, originals, retryOriginal, remove, message, hasUnsaved };
}
