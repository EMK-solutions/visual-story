'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { VoiceView } from '@/lib/story-voice';
import { fetchVoice } from './voice-api';

/** The voice for Review: it stays the same while a run is under way. */
export interface SettledVoice {
  /** The last voice that was read; null before the first. */
  view: VoiceView | null;
  /** Goes up when the voice is another one. */
  revision: number;
}

export interface LoadedVoice {
  status: 'loading' | 'ready' | 'failed';
  /** Null until the first read has ended and after a failure; while it is read again the one before. */
  view: VoiceView | null;
  /** Why it could not be read. */
  loadMessage: string | null;
}

const LOADING: LoadedVoice = { status: 'loading', view: null, loadMessage: null };

const isSameVoice = (one: VoiceView, other: VoiceView): boolean => JSON.stringify(one.voice) === JSON.stringify(other.voice);
/** The words of a recording never change, so it is enough to see which ones are there. */
const hasSameTranscripts = (one: VoiceView, other: VoiceView): boolean => Object.keys(one.transcripts).join() === Object.keys(other.transcripts).join();

/** The same object when nothing is new, so nothing is drawn or joined again for it. */
function settledWith(before: SettledVoice, view: VoiceView): SettledVoice {
  if (before.view === null) return { view, revision: before.revision };
  if (!isSameVoice(before.view, view)) return { view, revision: before.revision + 1 };
  return hasSameTranscripts(before.view, view) ? before : { ...before, view };
}

/** Reads the voice of a storyboard, on mount and on `read`; the answer to an older read is dropped. `isUnderWay`: a run is making a voice now. */
export function useVoiceView(storyboardId: string, isUnderWay: RefObject<boolean>) {
  const [loaded, setLoaded] = useState<LoadedVoice>(LOADING);
  const [settled, setSettled] = useState<SettledVoice>({ view: null, revision: 0 });
  const reads = useRef(0);

  const read = useCallback(async (): Promise<void> => {
    const number = (reads.current += 1);
    try {
      const view = await fetchVoice(storyboardId);
      if (number !== reads.current) return;
      setLoaded({ status: 'ready', view, loadMessage: null });
      const isPartial = isUnderWay.current;
      setSettled((before) => (isPartial && before.view !== null ? before : settledWith(before, view)));
    } catch (error) {
      if (number === reads.current) setLoaded({ status: 'failed', view: null, loadMessage: error instanceof Error ? error.message : 'The voice could not be read.' });
    }
  }, [storyboardId, isUnderWay]);

  const readAnew = useCallback((): void => {
    // A voice that is there stays while it is read again.
    setLoaded((before) => (before.view === null ? LOADING : before));
    void read();
  }, [read]);

  useEffect(() => {
    void read();
    return () => {
      reads.current += 1;
    };
  }, [read]);

  return { loaded, settled, read, readAnew };
}
