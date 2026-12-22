'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { projectDuration, type Project } from '@visual-flow/story-core';
import { useMapOutlines } from '../use-map-outlines';
import type { Playhead } from '../use-playhead';
import { useStoryClock } from '../use-story-clock';
import { isHeldAt, moveStart, reviewStops, stopIndexAt, type ReviewStop } from './review-time';

/** still: rests on a frame. playing: plays on. moving: plays one move to its end and rests there. */
export type ReviewPlayStatus = 'still' | 'playing' | 'moving';

export interface ReviewPlayback {
  stops: readonly ReviewStop[];
  timeSeconds: number;
  durationSeconds: number;
  status: ReviewPlayStatus;
  /** The maps of the story are loaded; before that nothing plays. */
  isReady: boolean;
  /** The frame shown. In a move that will rest: the frame it leads to. In a move while playing on: the frame it leaves. */
  frameId: string | null;
  pick(frameId: string): void;
  step(by: 1 | -1): void;
  toggle(): void;
  /** Plays the move into the frame shown; nothing on the first frame. */
  playMove(): void;
}

/** What the four actions read when they are called. */
interface Now {
  clock: Playhead;
  stops: readonly ReviewStop[];
  durationSeconds: number;
  status: ReviewPlayStatus;
  isReady: boolean;
  /** The stop shown, by its position. */
  index: number;
  setAim: (aim: number | null) => void;
}

function pickAt({ clock, stops, setAim }: Now, index: number): void {
  const stop = stops[index];
  if (!stop) return;
  setAim(null);
  clock.setPlaying(false);
  clock.setTimeSeconds(stop.stillSeconds);
}

/** Plays up to the still of a stop and rests there. */
function moveTo({ clock, stops, setAim }: Now, index: number): void {
  const stop = stops[index];
  if (!stop) return clock.setPlaying(false);
  setAim(index);
  clock.playTo(stop.stillSeconds);
}

function stepBy(now: Now, by: 1 | -1): void {
  const { index, status, stops, clock } = now;
  if (by === 1) return pickAt(now, Math.min(index + 1, stops.length - 1));
  // In a move while playing on, "back" is the frame the move leaves, which is the one shown.
  const isLeaving = status === 'playing' && !isHeldAt(stops, clock.timeSeconds);
  pickAt(now, isLeaving ? index : Math.max(index - 1, 0));
}

function togglePlay(now: Now): void {
  const { clock, stops, status, isReady, index, durationSeconds, setAim } = now;
  if (!isReady) return;
  if (status === 'playing') {
    // A pause in a move finishes the move: the page never rests between two frames.
    if (isHeldAt(stops, clock.timeSeconds)) return clock.setPlaying(false);
    return moveTo(now, index + 1);
  }
  setAim(null);
  if (clock.timeSeconds >= durationSeconds - 1e-6) clock.setTimeSeconds(0);
  clock.setPlaying(true);
}

function playMoveInto(now: Now): void {
  const { clock, stops, isReady, index } = now;
  if (!isReady || index <= 0) return;
  clock.setTimeSeconds(moveStart(stops, index));
  moveTo(now, index);
}

/**
 * The player of step 4: a story that plays, and that otherwise rests on the still of a key frame.
 * It opens on `startFrameId`, else on the first frame. `pick`, `step`, `toggle` and `playMove` stay the same while the time runs.
 */
export function useReviewPlayback(project: Project, startFrameId?: string): ReviewPlayback {
  const stops = useMemo(() => reviewStops(project), [project]);
  const durationSeconds = useMemo(() => projectDuration(project), [project]);
  const start = stops.find((stop) => stop.frameId === startFrameId) ?? stops[0];
  const clock = useStoryClock(null, durationSeconds, start?.stillSeconds ?? 0);
  const isReady = useMapOutlines(project).status === 'ready';
  /** The stop a move will rest on. */
  const [aim, setAim] = useState<number | null>(null);
  const status: ReviewPlayStatus = !clock.playing ? 'still' : aim === null ? 'playing' : 'moving';
  const index = status === 'moving' && aim !== null ? aim : stopIndexAt(stops, clock.timeSeconds);

  const nowRef = useRef<Now | null>(null);
  nowRef.current = { clock, stops, durationSeconds, status, isReady, index, setAim };
  const withNow = useCallback((act: (now: Now) => void) => {
    if (nowRef.current) act(nowRef.current);
  }, []);
  const pick = useCallback((frameId: string) => withNow((now) => pickAt(now, now.stops.findIndex((stop) => stop.frameId === frameId))), [withNow]);
  const step = useCallback((by: 1 | -1) => withNow((now) => stepBy(now, by)), [withNow]);
  const toggle = useCallback(() => withNow(togglePlay), [withNow]);
  const playMove = useCallback(() => withNow(playMoveInto), [withNow]);

  return { stops, timeSeconds: clock.timeSeconds, durationSeconds, status, isReady, frameId: stops[index]?.frameId ?? null, pick, step, toggle, playMove };
}
