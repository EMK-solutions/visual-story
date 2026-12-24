'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { JoinedVoice } from '@visual-flow/story-core';
import { useObjectUrl } from '../lab/use-object-url';
import { fetchJoinedSound } from './voice-api';

export type JoinedSound =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'failed'; message: string; retry: () => void };

/** One request for a sound: a new object for every other voice and every retry. */
interface Ask {
  storyboardId: string;
  joined: JoinedVoice;
  attempt: number;
}

type Answer = { ask: Ask } & ({ wav: Blob } | { message: string });

/** The sound of a joined voice, asked for again when `joined` is another object. The answer to an earlier request is dropped. */
export function useJoinedSound(storyboardId: string, joined: JoinedVoice | null): JoinedSound {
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
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return useMemo<JoinedSound>(() => {
    if (ask === null) return { status: 'none' };
    if (current === null) return { status: 'loading' };
    if ('message' in current) return { status: 'failed', message: current.message, retry };
    // The URL is made right after the sound came.
    return url === null ? { status: 'loading' } : { status: 'ready', url };
  }, [ask, current, url, retry]);
}
