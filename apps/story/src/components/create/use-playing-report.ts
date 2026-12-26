'use client';

import { useEffect } from 'react';

/** Told true when the story starts to move, and false when it rests or what plays it is gone. */
export type PlayingReport = (isPlaying: boolean) => void;

/** Tells whoever may replace the player that it is busy. */
export function usePlayingReport(isPlaying: boolean, report: PlayingReport | undefined): void {
  useEffect(() => {
    if (!isPlaying || report === undefined) return undefined;
    report(true);
    return () => report(false);
  }, [isPlaying, report]);
}
