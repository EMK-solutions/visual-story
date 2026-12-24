'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_VOICE_SECONDS } from '@/lib/wav';
import { microphoneMessage, openRecording, type RecordedSound, type RecordingSession } from './recording';

export type RecorderState =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'recording'; seconds: number; level: number }
  | { kind: 'converting' };

export interface Recorder {
  state: RecorderState;
  problem: string | null;
  start: () => Promise<void>;
  /** Ends the recording and keeps it. While the browser still asks for permission, it takes the request back. */
  stop: () => void;
  clearProblem: () => void;
}

export interface RecorderOptions {
  /** Leaving while it records, or while the recording is prepared, hands the sound on instead of throwing it away. */
  keepsOnLeave?: boolean;
}

const TICK_MS = 100;
const ENDED_MESSAGE = 'The microphone was disconnected. The recording so far was kept.';

/**
 * Records from the microphone. Leaving the page, or a clean-up that React runs in
 * development, cancels any session at once, also one that is still waiting for
 * the browser's permission when it arrives. At `maxSeconds` the recording stops and is handed on.
 * With `keepsOnLeave` a recording is ended, not cancelled: `onRecorded` is then called after the
 * component is gone, so it must belong to something that stays.
 */
export function useRecorder(
  onRecorded: (sound: RecordedSound) => void,
  maxSeconds = MAX_VOICE_SECONDS,
  { keepsOnLeave = false }: RecorderOptions = {},
): Recorder {
  const [state, setState] = useState<RecorderState>({ kind: 'idle' });
  const [problem, setProblem] = useState<string | null>(null);
  const sessionRef = useRef<RecordingSession | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isBusyRef = useRef(false);
  const isAskingRef = useRef(false);
  const generationRef = useRef(0);
  const onRecordedRef = useRef(onRecorded);
  const keepsOnLeaveRef = useRef(keepsOnLeave);
  const stopRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    onRecordedRef.current = onRecorded;
    keepsOnLeaveRef.current = keepsOnLeave;
  }, [onRecorded, keepsOnLeave]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const stop = useCallback(() => {
    if (isAskingRef.current) {
      // A session that still opens finds a newer generation and is cancelled in `start`.
      generationRef.current += 1;
      isAskingRef.current = false;
      isBusyRef.current = false;
      setState({ kind: 'idle' });
      return;
    }
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    clearTimer();
    const generation = generationRef.current;
    setState({ kind: 'converting' });
    session
      .stop()
      .then((sound) => {
        if (generation !== generationRef.current) {
          // Only leaving makes a newer generation while a recording is prepared.
          if (keepsOnLeaveRef.current) onRecordedRef.current(sound);
          return;
        }
        isBusyRef.current = false;
        setState({ kind: 'idle' });
        onRecordedRef.current(sound);
      })
      .catch((error: unknown) => {
        if (generation !== generationRef.current) return;
        isBusyRef.current = false;
        setState({ kind: 'idle' });
        setProblem(microphoneMessage(error));
      });
  }, [clearTimer]);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const start = useCallback(async () => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    isAskingRef.current = true;
    const generation = generationRef.current;
    setProblem(null);
    setState({ kind: 'asking' });
    let session: RecordingSession;
    try {
      session = await openRecording((reason) => {
        if (generation !== generationRef.current) return;
        if (reason === 'failed') {
          clearTimer();
          sessionRef.current = null;
          isBusyRef.current = false;
          setState({ kind: 'idle' });
          setProblem(microphoneMessage(null));
          return;
        }
        setProblem(ENDED_MESSAGE);
        stopRef.current();
      }, maxSeconds);
    } catch (error) {
      if (generation !== generationRef.current) return;
      isAskingRef.current = false;
      isBusyRef.current = false;
      setState({ kind: 'idle' });
      setProblem(microphoneMessage(error));
      return;
    }
    if (generation !== generationRef.current) {
      session.cancel();
      return;
    }
    isAskingRef.current = false;
    sessionRef.current = session;
    setState({ kind: 'recording', seconds: 0, level: 0 });
    timerRef.current = setInterval(() => {
      const seconds = session.elapsedSeconds();
      if (seconds >= maxSeconds) {
        stopRef.current();
        return;
      }
      setState({ kind: 'recording', seconds, level: session.level() });
    }, TICK_MS);
  }, [clearTimer, maxSeconds]);

  const clearProblem = useCallback(() => setProblem(null), []);

  useEffect(
    () => () => {
      generationRef.current += 1;
      isAskingRef.current = false;
      isBusyRef.current = false;
      clearTimer();
      const session = sessionRef.current;
      sessionRef.current = null;
      if (session && keepsOnLeaveRef.current) {
        // Nobody is left to read a message when this fails.
        session.stop().then((sound) => onRecordedRef.current(sound)).catch(() => undefined);
      } else {
        session?.cancel();
      }
      // A hot reload runs this clean-up and keeps the state.
      setState({ kind: 'idle' });
    },
    [clearTimer],
  );

  return { state, problem, start, stop, clearProblem };
}
