'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Playhead {
  timeSeconds: number;
  playing: boolean;
  setTimeSeconds: (seconds: number) => void;
  setPlaying: (playing: boolean | ((current: boolean) => boolean)) => void;
  /** Play forward and pause exactly at `seconds`: one step. */
  playTo: (seconds: number) => void;
}

/** A clock that starts paused, advances while playing, stops at the end, and can stop early at a target. */
export function usePlayhead(durationSeconds: number, startSeconds = 0): Playhead {
  const [timeSeconds, setTimeSeconds] = useState(startSeconds);
  const [playing, setPlaying] = useState(false);
  const stopAt = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // The first frame can carry a time from just before the clock started.
      const delta = Math.max(0, now - last) / 1000;
      last = now;
      setTimeSeconds((current) => Math.min(stopAt.current ?? durationSeconds, durationSeconds, current + delta));
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [playing, durationSeconds]);

  useEffect(() => {
    if (!playing) return;
    const target = stopAt.current ?? durationSeconds;
    if (timeSeconds >= target) {
      stopAt.current = null;
      setPlaying(false);
    }
  }, [playing, timeSeconds, durationSeconds]);

  const seek = useCallback((seconds: number) => {
    stopAt.current = null;
    setTimeSeconds(seconds);
  }, []);

  const play = useCallback((value: boolean | ((current: boolean) => boolean)) => {
    stopAt.current = null;
    setPlaying(value);
  }, []);

  const playTo = useCallback((seconds: number) => {
    stopAt.current = seconds;
    setPlaying(true);
  }, []);

  return { timeSeconds, playing, setTimeSeconds: seek, setPlaying: play, playTo };
}
