'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { VoiceRunAsk, VoiceRunState } from '@/lib/voice-run';
import { NO_CONNECTION_READ } from './studio-api';
import { NOT_SAVED } from './use-create-run';
import { VoiceRunTaken, fetchVoiceRun, startVoice, stopVoice } from './voice-api';

export const VOICE_POLL_MS = 1_000;
/** So many failed questions in a row are told to the author. */
const FAILURES_TO_TELL = 3;
const APP_RESTARTED = 'The app was restarted while the voice was made. The scenes that were ready are kept. Press the button again for the rest.';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'The voice could not be made.');

export interface VoiceRunOptions {
  storyboardId: string;
  flush: () => Promise<void>;
  hasUnsaved: () => boolean;
  /** Set here: a run is under way, as far as this page knows. */
  isUnderWay: RefObject<boolean>;
  /** Some scenes have a new voice. */
  onVoice: () => Promise<void>;
}

interface Listener {
  /** Whether to go on asking. */
  onAnswer: (run: VoiceRunState | null) => boolean;
  /** Several questions in a row had no answer. */
  onSilence: () => void;
}

/** Asks for the run until `onAnswer` has enough, each time `VOICE_POLL_MS` after the last answer. Returns how to end it. */
function pollVoiceRun(storyboardId: string, { onAnswer, onSilence }: Listener): () => void {
  let isOver = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const askLater = (): void => {
    timer = setTimeout(() => void ask(), VOICE_POLL_MS);
  };
  const ask = async (): Promise<void> => {
    const answer = await fetchVoiceRun(storyboardId).catch(() => undefined);
    if (isOver) return;
    failures = answer === undefined ? failures + 1 : 0;
    if (failures >= FAILURES_TO_TELL) onSilence();
    if (answer === undefined || onAnswer(answer)) askLater();
  };
  askLater();
  return () => {
    isOver = true;
    clearTimeout(timer);
  };
}

/** Follows the run of the server: its state, and `onVoice` when a scene was finished and once at the end. */
function useFollowedRun({ storyboardId, isUnderWay, onVoice }: VoiceRunOptions) {
  const [run, setRun] = useState<VoiceRunState | null>(null);
  /** Stays until the next start, an accepted *Stop* or the end of the run. */
  const [message, setRunMessage] = useState<string | null>(null);
  /** The app does not answer; the next answer takes it back. */
  const [isSilent, setIsSilent] = useState(false);
  const known = useRef<VoiceRunState | null>(null);
  /** Goes up with everything that makes the answer to an older question worthless. */
  const turn = useRef(0);
  const endPoll = useRef<() => void>(() => undefined);

  const show = useCallback((next: VoiceRunState | null): void => {
    known.current = next;
    setRun(next);
  }, []);

  /** Drops what was asked before and is not answered yet, and says whose turn it is now. */
  const takeTurn = useCallback((): number => {
    endPoll.current();
    return (turn.current += 1);
  }, []);

  /** Shows an answer of the server. Whether the run goes on. */
  const take = useCallback(
    (next: VoiceRunState | null): boolean => {
      const isFurther = (next?.done.length ?? 0) > (known.current?.done.length ?? 0);
      const goesOn = next !== null && next.status !== 'done';
      isUnderWay.current = goesOn;
      show(next);
      setIsSilent(false);
      if (!goesOn) setRunMessage(next === null ? APP_RESTARTED : null);
      if (isFurther || !goesOn) void onVoice();
      return goesOn;
    },
    [isUnderWay, onVoice, show],
  );

  const follow = useCallback(
    (first: VoiceRunState | null): void => {
      takeTurn();
      setRunMessage(null);
      if (take(first)) endPoll.current = pollVoiceRun(storyboardId, { onAnswer: take, onSilence: () => setIsSilent(true) });
    },
    [storyboardId, take, takeTurn],
  );

  return { run, runMessage: isSilent ? NO_CONNECTION_READ : message, setRunMessage, show, follow, turn, takeTurn };
}
type FollowedRun = ReturnType<typeof useFollowedRun>;

/** Asks for the run once and follows one that goes on. `isVoiceNew`: a run that has ended meanwhile may have changed the voice. */
type LookForRun = (isVoiceNew?: boolean) => Promise<void>;

/** Finds a run that goes on in the server, on mount and on the returned call. One that has ended before is not shown. */
function useRunLook({ storyboardId, isUnderWay, onVoice }: VoiceRunOptions, { follow, turn, takeTurn }: FollowedRun, isBusy: RefObject<boolean>): LookForRun {
  const look = useCallback<LookForRun>(async (isVoiceNew = false) => {
    if (isBusy.current || isUnderWay.current) return;
    const mine = takeTurn();
    // Without an answer there is nothing to follow; the voice itself says that the app is not there.
    const found = await fetchVoiceRun(storyboardId).catch(() => null);
    if (mine !== turn.current) return;
    if (found !== null && found.status !== 'done') follow(found);
    else if (isVoiceNew) void onVoice();
  }, [storyboardId, isUnderWay, onVoice, isBusy, follow, turn, takeTurn]);

  useEffect(() => {
    void look();
    return () => {
      takeTurn();
      isUnderWay.current = false;
    };
  }, [look, takeTurn, isUnderWay]);

  return look;
}

/** Starts a run; `isStarting` until it is known whether there is one. */
function useRunStart(options: VoiceRunOptions, { setRunMessage, show, follow, turn, takeTurn }: FollowedRun, isBusy: RefObject<boolean>, look: LookForRun) {
  const { storyboardId, isUnderWay } = options;
  const [isStarting, setIsStarting] = useState(false);
  const saveRef = useRef(options);
  saveRef.current = options;

  /** Saves and asks for the run; null when the page was left meanwhile. */
  const start = useCallback(
    async (ask: VoiceRunAsk, mine: number): Promise<VoiceRunState | null> => {
      await saveRef.current.flush();
      if (mine !== turn.current) return null;
      if (saveRef.current.hasUnsaved()) throw new Error(NOT_SAVED);
      return startVoice(storyboardId, ask);
    },
    [storyboardId, turn],
  );

  const generate = useCallback(
    async (ask: VoiceRunAsk): Promise<void> => {
      if (isBusy.current || isUnderWay.current) return;
      const mine = takeTurn();
      isBusy.current = true;
      setIsStarting(true);
      show(null);
      setRunMessage(null);
      let isTaken = false;
      try {
        const started = await start(ask, mine);
        if (started !== null && mine === turn.current) follow(started);
      } catch (error) {
        isTaken = error instanceof VoiceRunTaken && mine === turn.current;
        if (mine === turn.current) setRunMessage(messageOf(error));
      }
      isBusy.current = false;
      // Another tab was first: this page follows its run, or reads the voice it has made.
      if (isTaken) await look(true);
      setIsStarting(false);
    },
    [isUnderWay, takeTurn, show, setRunMessage, start, turn, follow, look, isBusy],
  );
  return { isStarting, generate };
}

function useRunStop({ storyboardId, isUnderWay }: VoiceRunOptions, { setRunMessage, follow, turn }: FollowedRun): () => Promise<void> {
  return useCallback(async (): Promise<void> => {
    if (!isUnderWay.current) return;
    // The question under way goes on: when stopping fails, the run is still followed.
    const mine = turn.current;
    try {
      const stopped = await stopVoice(storyboardId);
      if (mine === turn.current && isUnderWay.current) follow(stopped);
    } catch (error) {
      if (mine === turn.current) setRunMessage(messageOf(error));
    }
  }, [storyboardId, isUnderWay, turn, follow, setRunMessage]);
}

/** Starts, follows and stops the making of a voice. After unmount nothing is set, asked or left waiting. */
export function useVoiceRun(options: VoiceRunOptions) {
  const followed = useFollowedRun(options);
  const isBusy = useRef(false);
  const look = useRunLook(options, followed, isBusy);
  const { isStarting, generate } = useRunStart(options, followed, isBusy, look);
  const stop = useRunStop(options, followed);
  return { run: followed.run, runMessage: followed.runMessage, isStarting, generate, stop, look };
}
