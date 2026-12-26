'use client';

import { useEffect, useRef, useState } from 'react';
import type { OriginalFile } from '@/components/voice/file-sound';
import { createLimiter } from '@/lib/limiter';
import type { SavedOriginal } from './use-adding';
import { keepOriginal } from './voice-api';

export type OriginalState = { status: 'sending' } | { status: 'failed'; message: string };

export interface Originals {
  /** By recording id; nothing for one that is kept or was not tried by this page. */
  originals: Readonly<Record<string, OriginalState>>;
  keep(saved: readonly SavedOriginal[]): void;
  /** Sends the same file again after a failure. */
  retry(recordingId: string): void;
  /** The recording is gone: its file is not sent any more. */
  forget(recordingId: string): void;
}

export interface OriginalsOptions {
  storyboardId: string;
  /** Reads the voice again. */
  refresh: () => Promise<void>;
}

/** What became of each file; after unmount nothing is set. */
function useOriginalStates() {
  const [originals, setOriginals] = useState<Originals['originals']>({});
  const isLeft = useRef(false);
  useEffect(() => {
    isLeft.current = false;
    return () => {
      isLeft.current = true;
    };
  }, []);
  /** Null: it is not shown any more. */
  const show = (recordingId: string, state: OriginalState | null): void => {
    if (isLeft.current) return;
    setOriginals(({ [recordingId]: _before, ...others }) => (state === null ? others : { ...others, [recordingId]: state }));
  };
  return { originals, isLeft, show };
}

/** Sends the original files of saved recordings, one at a time because they are large. A failure never touches the recording. */
export function useOriginals({ storyboardId, refresh }: OriginalsOptions): Originals {
  const { originals, isLeft, show } = useOriginalStates();
  /** What is still to be sent or has failed. */
  const files = useRef(new Map<string, OriginalFile>());
  const [inTurn] = useState(() => createLimiter(1));

  const forget = (recordingId: string): void => {
    files.current.delete(recordingId);
    show(recordingId, null);
  };

  const send = async (recordingId: string, original: OriginalFile): Promise<void> => {
    const isWanted = (): boolean => !isLeft.current && files.current.get(recordingId) === original;
    if (!isWanted()) return;
    try {
      await keepOriginal(storyboardId, recordingId, original);
    } catch (error) {
      if (isWanted()) show(recordingId, { status: 'failed', message: error instanceof Error ? error.message : 'The file could not be sent.' });
      return;
    }
    // Read first: until then the row would say that only the sound is kept.
    if (isWanted()) await refresh();
    if (isWanted()) forget(recordingId);
  };

  const keep = (saved: readonly SavedOriginal[]): void => {
    for (const { recordingId, original } of saved) {
      files.current.set(recordingId, original);
      show(recordingId, { status: 'sending' });
      void inTurn(() => send(recordingId, original));
    }
  };

  const retry = (recordingId: string): void => {
    const original = files.current.get(recordingId);
    if (original !== undefined && originals[recordingId]?.status === 'failed') keep([{ recordingId, original }]);
  };

  return { originals, keep, retry, forget };
}
