'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { JoinedVoice } from '@visual-flow/story-core';
import { useObjectUrl } from '../lab/use-object-url';
import type { ReviewVoice } from './use-voiced-version';
import { fetchJoinedSound } from './voice-api';

export type JoinedSound =
  | { status: 'none' }
  | { status: 'loading' }
  /** `fail`: it came, but its element cannot play it. */
  | { status: 'ready'; url: string; fail: () => void }
  | { status: 'failed'; message: string; retry: () => void };

/** One request for a sound: a new object for every other voice and every retry. */
interface Ask {
  storyboardId: string;
  joined: JoinedVoice;
  attempt: number;
}

const NOT_PLAYED = 'The sound of the voice could not be played.';

/** The voice the sound is made from, read again before the sound is asked for again. */
export type VoiceReads = Pick<ReviewVoice, 'status' | 'view' | 'reload'>;

/** A retry first reads the voice again when there is `voice`: its recordings may be others by now. `ask` is called once that read has ended, also when it failed. */
function useReadBefore(voice: VoiceReads | undefined, ask: () => void) {
  const [before, setBefore] = useState<Pick<VoiceReads, 'view'> | null>(null);
  // Every read that ends brings a new view, or fails.
  const isRead = before !== null && voice !== undefined && voice.status !== 'loading' && (voice.status === 'failed' || voice.view !== before.view);
  useEffect(() => {
    if (!isRead) return;
    setBefore(null);
    ask();
  }, [isRead, ask]);
  const view = voice?.view ?? null;
  const reload = voice?.reload;
  const retry = useCallback(() => {
    if (reload === undefined) return ask();
    setBefore({ view });
    reload();
  }, [ask, reload, view]);
  return { isReading: before !== null, retry };
}

type Answer = { ask: Ask } & ({ wav: Blob } | { message: string });

/** The sound of a joined voice, asked for again when `joined` is another object. The answer to an earlier request is dropped. `voice`: read again before a retry. */
export function useJoinedSound(storyboardId: string, joined: JoinedVoice | null, voice?: VoiceReads): JoinedSound {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const ask = useMemo<Ask | null>(() => (joined === null ? null : { storyboardId, joined, attempt }), [storyboardId, joined, attempt]);

  useEffect(() => {
    if (ask === null) return undefined;
    const request = new AbortController();
    const take = (next: Answer) => {
      if (!request.signal.aborted) setAnswer(next);
    };
    fetchJoinedSound(ask.storyboardId, ask.joined, request.signal).then(
      (wav) => take({ ask, wav }),
      (error: unknown) => take({ ask, message: error instanceof Error ? error.message : 'The sound of the voice could not be read.' }),
    );
    return () => request.abort();
  }, [ask]);

  const current = ask !== null && answer?.ask === ask ? answer : null;
  const url = useObjectUrl(current && 'wav' in current ? current.wav : null);
  const askAgain = useCallback(() => setAttempt((count) => count + 1), []);
  const { isReading, retry } = useReadBefore(voice, askAgain);

  return useMemo<JoinedSound>(() => {
    if (ask === null) return { status: 'none' };
    if (isReading || current === null) return { status: 'loading' };
    if ('message' in current) return { status: 'failed', message: current.message, retry };
    // The URL is made right after the sound came.
    return url === null ? { status: 'loading' } : { status: 'ready', url, fail: () => setAnswer({ ask, message: NOT_PLAYED }) };
  }, [ask, current, url, retry, isReading]);
}
