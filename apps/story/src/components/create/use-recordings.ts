'use client';

import { useEffect, useRef, useState } from 'react';
import type { OriginalFile, SavableSound } from '@/components/voice/file-sound';
import type { RecordedSound } from '@/components/voice/recording';
import { useRecorder, type Recorder } from '@/components/voice/use-recorder';
import type { OriginalExtension } from '@/lib/story-voice';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';
import type { AddItem } from './adding';
import { useAdding, type Adding } from './use-adding';
import { useOriginals, type Originals } from './use-originals';
import { deleteRecording } from './voice-api';

/** A recording from the microphone that is not saved. `sceneIds`: what was to be read; null: the author spoke freely. */
export interface Take {
  sound: RecordedSound;
  sceneIds: readonly string[] | null;
}

export interface RecordingsState extends Omit<Adding, 'addSound' | 'hasWaitingOriginals'>, Pick<Originals, 'originals'> {
  /** The microphone. It belongs to the workspace, so a take is not lost when the author goes to another scene or step. */
  recorder: Pick<Recorder, 'state' | 'problem' | 'stop' | 'clearProblem'>;
  /** The scenes chosen at the last `record`; null: none, the author speaks freely. */
  recordedScenes: readonly string[] | null;
  /** Starts the microphone. Nothing while it is on, or a take is prepared or waits: a late take never replaces a newer one. */
  record(sceneIds: readonly string[] | null): void;
  take: Take | null;
  /** Saves the take and looks for its words. Nothing while there is a batch: the take stays. */
  useTake(): void;
  /** Throws the take away. */
  dropTake(): void;
  retryOriginal(recordingId: string): void;
  /** Deletes a recording with its files and its parts. */
  remove(recordingId: string): Promise<void>;
  /** Why the last deletion failed. */
  message: string | null;
  /** Something would be lost with the page: the microphone is on, a take, a sound on its way or whose saving failed, an original that waits or is on its way. */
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
const EXTENSION_OF_TYPE: Readonly<Record<string, OriginalExtension>> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' };

/** Null for a type the server does not keep. */
function originalOf(blob: Blob | undefined): OriginalFile | null {
  // The browser adds parameters: 'audio/webm;codecs=opus'.
  const extension = EXTENSION_OF_TYPE[blob?.type.split(';')[0].trim().toLowerCase() ?? ''];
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

/** The microphone and the take it leaves, with the scenes that were to be read. */
function useTakes() {
  const [take, setTake] = useState<Take | null>(null);
  const [recordedScenes, setRecordedScenes] = useState<readonly string[] | null>([]);
  /** What they are also before the next drawing. */
  const now = useRef({ take, recordedScenes });
  const showTake = (next: Take | null): void => {
    now.current = { ...now.current, take: next };
    setTake(next);
  };
  const recorder = useRecorder((sound) => showTake({ sound, sceneIds: now.current.recordedScenes }), MAX_RECORDING_SECONDS);

  const record = (sceneIds: readonly string[] | null): void => {
    if (recorder.state.kind !== 'idle' || now.current.take !== null) return;
    now.current = { ...now.current, recordedScenes: sceneIds };
    setRecordedScenes(sceneIds);
    void recorder.start();
  };

  const dropTake = (): void => {
    recorder.clearProblem();
    showTake(null);
  };

  return { recorder, take, now, recordedScenes, record, dropTake };
}

/** The author's own recordings of the open storyboard: recording, adding, deleting. It lives with the workspace, so all of it goes on in another scene or step. */
export function useRecordings({ storyboardId, refresh }: RecordingsOptions): RecordingsState {
  const { originals, keep, retry: retryOriginal, forget } = useOriginals({ storyboardId, refresh });
  const { addSound, hasWaitingOriginals, ...adding } = useAdding({ storyboardId, refresh, onSaved: keep });
  const { recorder, take, now, recordedScenes, record, dropTake } = useTakes();
  const [message, setMessage] = useState<string | null>(null);
  const latestItems = useRef(adding.items);
  latestItems.current = adding.items;

  const hasUnsaved =
    recorder.state.kind !== 'idle' || take !== null || adding.items.some(isUnsavedItem) || hasWaitingOriginals || Object.values(originals).some(({ status }) => status === 'sending');
  useCloseQuestion(hasUnsaved);

  const saveTake = (): void => {
    const waiting = now.current.take;
    if (waiting === null || adding.batch !== null) return;
    addSound(savableTake(waiting.sound), waiting.sceneIds);
    dropTake();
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

  return { ...adding, recorder, recordedScenes, record, take, useTake: saveTake, dropTake, originals, retryOriginal, remove, message, hasUnsaved };
}
