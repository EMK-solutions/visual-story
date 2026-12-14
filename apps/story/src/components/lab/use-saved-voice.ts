'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceOrigin, VoiceRecord } from '@/lib/voice-record';
import { deleteVoice, fetchVoice, fetchVoiceSound, saveVoiceLines, saveVoiceSound, transcribeVoice } from './voice-api';
import { useObjectUrl } from './use-object-url';

export interface VoiceTake {
  wav: Blob;
  /** The story's lines when Record was pressed. */
  lines: string[];
}

export interface SavedVoice {
  hasSound: boolean;
  sound: { url: string } | null;
  record: VoiceRecord | null;
  /** Who speaks: `{}` for the author's own recording, `source: 'generated'` and the voice's name for a generated voice. */
  origin: VoiceOrigin;
  isLoading: boolean;
  busy: boolean;
  problem: string | null;
  /** The saved recording could not be loaded, so there may be one: offer `reload`, not a new recording. */
  isLoadFailed: boolean;
  reload: () => void;
  clearProblem: () => void;
  /** Saves the take (when given) with the lines that were read, and transcribes. Answers whether the sound is now saved beside the story. */
  transcribe: (take: VoiceTake | null) => Promise<boolean>;
  /** Takes these lines as the ones that were read, so a changed story is matched with the same words. */
  matchAgain: (lines: readonly string[]) => Promise<void>;
  remove: () => Promise<void>;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'The request failed.');

/** What is known of one story's recording. */
interface Loaded {
  name: string | null;
  blob: Blob | null;
  record: VoiceRecord | null;
  origin: VoiceOrigin;
  isLoading: boolean;
  isLoadFailed: boolean;
  busy: boolean;
  problem: string | null;
}

const nothingOf = (name: string | null): Loaded => ({
  name,
  blob: null,
  record: null,
  origin: {},
  isLoading: false,
  isLoadFailed: false,
  busy: false,
  problem: null,
});

/**
 * The recording saved beside a story, loaded when it is first wanted.
 * The lab stays while its story changes, so everything is kept together with
 * the story's name: nothing of one story ever shows for another, and an answer
 * that arrives after the story was left is ignored.
 */
export function useSavedVoice(name: string | null, isWanted: boolean): SavedVoice {
  const [loaded, setLoaded] = useState<Loaded>(() => nothingOf(name));
  const startedRef = useRef(false);
  /** The time spent with one story. Opening it a second time is another visit. */
  const visitRef = useRef({ isOver: false });
  /** Lines on their way into the record. A new recording waits for them: they belong to the old one. */
  const matchingRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const visit = { isOver: false };
    visitRef.current = visit;
    startedRef.current = false;
    setLoaded(nothingOf(name));
    return () => {
      visit.isOver = true;
    };
  }, [name]);

  /** Writes for the story that is open now; does nothing once that story was left. */
  const writer = useCallback(() => {
    const visit = visitRef.current;
    return (change: Partial<Omit<Loaded, 'name'>>): void => {
      if (!visit.isOver) setLoaded((current) => ({ ...current, ...change }));
    };
  }, []);

  const load = useCallback(async () => {
    if (!name) return;
    const write = writer();
    write({ isLoading: true, isLoadFailed: false, problem: null });
    try {
      const saved = await fetchVoice(name);
      const blob = saved.hasSound ? await fetchVoiceSound(name) : null;
      write({ blob, record: saved.record, origin: saved.origin ?? {}, isLoading: false });
    } catch (error) {
      write({ isLoading: false, isLoadFailed: true, problem: messageOf(error) });
    }
  }, [name, writer]);

  useEffect(() => {
    if (!isWanted || !name || startedRef.current) return;
    startedRef.current = true;
    void load();
  }, [isWanted, name, load]);

  const transcribe = useCallback(
    async (take: VoiceTake | null): Promise<boolean> => {
      if (!name) return false;
      const write = writer();
      write({ busy: true, problem: null });
      let isSaved = take === null;
      try {
        if (matchingRef.current) await matchingRef.current;
        if (take) {
          await saveVoiceSound(name, take.wav, take.lines);
          isSaved = true;
          write({ blob: take.wav, record: null, origin: {} });
        }
        const record = await transcribeVoice(name);
        if (record.source !== 'generated') write({ record, busy: false });
        else {
          // The server may have cut this sound. The old one must not play with the new times, also when the new one can't be loaded.
          const loadedAgain = await fetchVoiceSound(name).then(
            (blob) => ({ blob, record }),
            (error: unknown) => ({ blob: null, record: null, isLoadFailed: true, problem: messageOf(error) }),
          );
          write({ ...loadedAgain, busy: false });
        }
      } catch (error) {
        write({ busy: false, problem: messageOf(error) });
      }
      return isSaved;
    },
    [name, writer],
  );

  const matchAgain = useCallback(
    (lines: readonly string[]): Promise<void> => {
      if (!name) return Promise.resolve();
      const write = writer();
      const save = async (): Promise<void> => {
        write({ busy: true, problem: null });
        try {
          write({ record: await saveVoiceLines(name, lines), busy: false });
        } catch (error) {
          write({ busy: false, problem: messageOf(error) });
        }
      };
      const saving = save().finally(() => {
        if (matchingRef.current === saving) matchingRef.current = null;
      });
      matchingRef.current = saving;
      return saving;
    },
    [name, writer],
  );

  const remove = useCallback(async () => {
    if (!name) return;
    const write = writer();
    write({ busy: true, problem: null });
    try {
      await deleteVoice(name);
      write({ blob: null, record: null, origin: {}, busy: false });
    } catch (error) {
      write({ busy: false, problem: messageOf(error) });
    }
  }, [name, writer]);

  const clearProblem = useCallback(() => writer()({ problem: null }), [writer]);

  // Until the effect above has run, the values are still those of the story before.
  const { blob, record, origin, isLoading, isLoadFailed, busy, problem } = loaded.name === name ? loaded : nothingOf(name);
  const url = useObjectUrl(blob);

  return {
    hasSound: blob !== null,
    sound: blob && url ? { url } : null,
    record,
    origin,
    isLoading,
    isLoadFailed,
    busy,
    problem,
    reload: () => void load(),
    clearProblem,
    transcribe,
    matchAgain,
    remove,
  };
}
