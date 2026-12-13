'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceRecord } from '@/lib/voice-record';
import { deleteVoice, fetchVoice, fetchVoiceSound, saveVoiceSound, transcribeVoice } from './voice-api';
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
  isLoading: boolean;
  busy: boolean;
  problem: string | null;
  /** The saved recording could not be loaded, so there may be one: offer `reload`, not a new recording. */
  isLoadFailed: boolean;
  reload: () => void;
  clearProblem: () => void;
  /** Saves the take (when given) with the lines that were read, and transcribes. Answers whether the sound is now saved beside the story. */
  transcribe: (take: VoiceTake | null) => Promise<boolean>;
  remove: () => Promise<void>;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'The request failed.');

/**
 * The recording saved beside a story, loaded when the panel is first opened.
 * An answer that arrives after the panel went away is ignored.
 */
export function useSavedVoice(name: string | null, open: boolean): SavedVoice {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [record, setRecord] = useState<VoiceRecord | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadFailed, setIsLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const url = useObjectUrl(blob);
  const startedRef = useRef(false);
  const aliveRef = useRef(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!name) return;
    setIsLoading(true);
    setIsLoadFailed(false);
    setProblem(null);
    try {
      const saved = await fetchVoice(name);
      const sound = saved.hasSound ? await fetchVoiceSound(name) : null;
      if (!aliveRef.current) return;
      setBlob(sound);
      setRecord(saved.record);
    } catch (error) {
      if (!aliveRef.current) return;
      setIsLoadFailed(true);
      setProblem(messageOf(error));
    } finally {
      if (aliveRef.current) setIsLoading(false);
    }
  }, [name]);

  useEffect(() => {
    if (!open || !name || startedRef.current) return;
    startedRef.current = true;
    void load();
  }, [open, name, load]);

  const transcribe = useCallback(
    async (take: VoiceTake | null): Promise<boolean> => {
      if (!name) return false;
      setBusy(true);
      setProblem(null);
      let isSaved = take === null;
      try {
        if (take) {
          await saveVoiceSound(name, take.wav, take.lines);
          isSaved = true;
          if (aliveRef.current) {
            setBlob(take.wav);
            setRecord(null);
          }
        }
        const next = await transcribeVoice(name);
        if (aliveRef.current) setRecord(next);
      } catch (error) {
        if (aliveRef.current) setProblem(messageOf(error));
      } finally {
        if (aliveRef.current) setBusy(false);
      }
      return isSaved;
    },
    [name],
  );

  const remove = useCallback(async () => {
    if (!name) return;
    setBusy(true);
    setProblem(null);
    try {
      await deleteVoice(name);
      if (aliveRef.current) {
        setBlob(null);
        setRecord(null);
      }
    } catch (error) {
      if (aliveRef.current) setProblem(messageOf(error));
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [name]);

  const clearProblem = useCallback(() => setProblem(null), []);

  return {
    hasSound: blob !== null,
    sound: blob && url ? { url } : null,
    record,
    isLoading,
    isLoadFailed,
    busy,
    problem,
    reload: () => void load(),
    clearProblem,
    transcribe,
    remove,
  };
}
