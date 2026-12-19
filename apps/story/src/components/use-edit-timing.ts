'use client';

import { useEffect, useState } from 'react';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';

export interface EditTiming {
  assemblyMs: number | null;
  screenMs: number | null;
}

interface Options {
  /** Runs the callback before the next paint and returns its cancel; omitted: `requestAnimationFrame`. */
  frame?: (callback: () => void) => () => void;
  now?: () => number;
}

const animationFrame = (callback: () => void): (() => void) => {
  const handle = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(handle);
};

/** The assembly time of the layout drawn after the author's last change, and the time from that change to the first frame painted with it (TM P7). */
export function useEditTiming(revision: number, appliedAt: number | null, measured: MeasuredLayout, isRefreshing: boolean, options?: Options): EditTiming {
  const [screen, setScreen] = useState<{ revision: number; ms: number } | null>(null);
  const frame = options?.frame ?? animationFrame;
  const now = options?.now ?? (() => performance.now());
  const isDrawn = appliedAt !== null && measured.status === 'ready' && !isRefreshing;
  const hasScreen = screen?.revision === revision;
  useEffect(() => {
    if (!isDrawn || hasScreen || appliedAt === null) return;
    return frame(() => setScreen({ revision, ms: now() - appliedAt }));
    // `frame` and `now` are read once per drawn layout; the defaults are stable functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, appliedAt, measured, isRefreshing]);
  return {
    assemblyMs: isDrawn && measured.status === 'ready' ? measured.ms : null,
    screenMs: hasScreen && screen !== null ? screen.ms : null,
  };
}
