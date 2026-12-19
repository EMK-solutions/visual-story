'use client';

import { useEffect, useState } from 'react';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';

export interface EditTiming {
  assemblyMs: number | null;
  screenMs: number | null;
}

/** What the timing of the author's last change is read from. */
export interface EditTimingAt {
  /** `TextEditsState.revision`: +1 per change of the edits. */
  revision: number;
  /** `TextEditsState.appliedAt`: when the author last changed the edits; null before any change. */
  appliedAt: number | null;
  /** The measured layout in use (the held one while new letters load). */
  measured: MeasuredLayout;
  isRefreshing: boolean;
  /** The measured layout is drawn: the edits are on screen. */
  isMeasuredShown: boolean;
}

export interface EditTimingOptions {
  /** Runs the callback once the next frame is painted and returns its cancel; omitted: `requestAnimationFrame`, then a task. */
  frame?: (callback: () => void) => () => void;
  now?: () => number;
}

/** After the next paint: a frame, then a task, since `requestAnimationFrame` runs before the frame is painted (TM P7.fix). */
const afterPaint = (callback: () => void): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const handle = requestAnimationFrame(() => {
    timer = setTimeout(callback, 0);
  });
  return () => {
    cancelAnimationFrame(handle);
    if (timer !== null) clearTimeout(timer);
  };
};

/** The measured layout of the current revision, and the one drawn before it changed. */
interface Seen {
  revision: number;
  latest: MeasuredLayout;
  before: MeasuredLayout;
}

/**
 * The assembly time of the layout drawn after the author's last change, and the time from that change to the first frame
 * painted with it (TM P7). Nothing while the stored layout is drawn, or while the drawn layout is still the one from before
 * the change (new letters loading, or a change that leaves the answer as it was).
 */
export function useEditTiming(at: EditTimingAt, options?: EditTimingOptions): EditTiming {
  const { revision, appliedAt, measured, isRefreshing, isMeasuredShown } = at;
  const [seen, setSeen] = useState<Seen>({ revision, latest: measured, before: measured });
  const [screen, setScreen] = useState<{ revision: number; ms: number } | null>(null);
  // Information from earlier renders, kept the React way: state set during render.
  let current = seen;
  if (seen.revision !== revision) current = { revision, latest: measured, before: seen.latest };
  else if (seen.latest !== measured) current = { ...seen, latest: measured };
  if (current !== seen) setSeen(current);
  const isDrawn = appliedAt !== null && isMeasuredShown && measured.status === 'ready' && !isRefreshing && measured !== current.before;
  const hasScreen = screen?.revision === revision;
  const frame = options?.frame ?? afterPaint;
  const now = options?.now ?? (() => performance.now());
  useEffect(() => {
    if (!isDrawn || hasScreen || appliedAt === null) return;
    return frame(() => setScreen({ revision, ms: now() - appliedAt }));
    // `frame` and `now` are read once per drawn layout; the defaults are stable functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, appliedAt, isDrawn, hasScreen]);
  return {
    assemblyMs: isDrawn && measured.status === 'ready' ? measured.ms : null,
    screenMs: isDrawn && hasScreen && screen !== null ? screen.ms : null,
  };
}
