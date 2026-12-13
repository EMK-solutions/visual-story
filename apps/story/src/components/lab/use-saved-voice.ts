'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceRecord } from '@/lib/voice-record';
import { deleteVoice, fetchVoice, fetchVoiceSound, saveVoiceSound, transcribeVoice } from './voice-api';
import { useObjectUrl } from './use-object-url';

export interface SavedVoice {
  hasSound: boolean;
  sound: { url: string } | null;
  record: VoiceRecord | null;
  isLoading: boolean;
  busy: boolean;
  problem: string | null;
  /** Saves the take (when given) and transcribes. Answers whether the sound is now saved beside the story. */
  transcribe: (take: Blob | null, lines: string[]) => Promise<boolean>;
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
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const url = useObjectUrl(blob);
  const startedRef = useRef(false);
  const aliveRef = useRef(false);
  const linesRef = useRef<string[] | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open || !name || startedRef.current) return;
    startedRef.current = true;
    setIsLoading(true);
    void (async () => {
      try {
        const saved = await fetchVoice(name);
        const sound = saved.hasSound ? await fetchVoiceSound(name) : null;
        if (!aliveRef.current) return;
        setBlob(sound);
        setRecord(saved.record);
      } catch (error) {
        if (aliveRef.current) setProblem(messageOf(error));
      } finally {
        if (aliveRef.current) setIsLoading(false);
      }
    })();
  }, [open, name]);

  const transcribe = useCallback(
    async (take: Blob | null, lines: string[]): Promise<boolean> => {
      if (!name) return false;
      setBusy(true);
      setProblem(null);
      let isSaved = take === null;
      try {
        if (take) {
          await saveVoiceSound(name, take);
          isSaved = true;
          if (aliveRef.current) {
            setBlob(take);
            setRecord(null);
            linesRef.current = lines;
          }
        }
        const next = await transcribeVoice(name, take ? lines : (linesRef.current ?? lines));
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

  return { hasSound: blob !== null, sound: blob && url ? { url } : null, record, isLoading, busy, problem, transcribe, remove };
}
