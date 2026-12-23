'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { motionOnly, projectDuration, storylineOutline, type Project, type StorylineOutline } from '@visual-flow/story-core';
import { sceneRange, type SceneRange, type SceneScope } from '../scene-range';
import { useMapOutlines } from '../use-map-outlines';
import type { Playhead } from '../use-playhead';
import { useStoryClock } from '../use-story-clock';
import { KEY_FRAME_STAY_SECONDS } from './review-config';
import { isHeldAt, moveStart, reviewStops, stopIndexAt, stopsOfOutline, type ReviewStop } from './review-time';
import { useReviewChoices, type PlayAs, type ReviewChoices } from './use-review-choices';

/** still: rests on a frame. playing: plays on. moving: plays one move to its end and rests there. scrubbing: the slider is held. */
export type ReviewPlayStatus = 'still' | 'playing' | 'moving' | 'scrubbing';

export interface ReviewPlayback {
  /** The story as it plays: with *Motion only* without the waits for its speech. */
  project: Project;
  outline: StorylineOutline;
  stops: readonly ReviewStop[];
  /** The scenes the controls cover, and where *Play* ends. */
  range: SceneRange;
  timeSeconds: number;
  /** The moment drawn: without simulated moves always the still of the frame shown. */
  stageSeconds: number;
  /** The picture drawn is a finished one. */
  isWhole: boolean;
  durationSeconds: number;
  status: ReviewPlayStatus;
  /** The maps of the story are loaded; before that nothing plays. */
  isReady: boolean;
  /** The frame shown. In a move that will rest: the frame it leads to. In a move while playing on: the frame it leaves. */
  frameId: string | null;
  choices: ReviewChoices;
  pick(frameId: string): void;
  step(by: 1 | -1): void;
  /** Plays or pauses. Playing turns to *Motion only* until the author has chosen how it plays. */
  toggle(): void;
  /** From the first frame of the scenes covered. */
  restart(): void;
  /** Plays the move into the frame shown, simulated also when the rest is not; nothing on the first frame. */
  playMove(): void;
  /** The slider is dragged to a moment. */
  scrub(seconds: number): void;
  /** The slider is let go: rests on the frame shown. */
  settle(): void;
  setPlayAs(playAs: PlayAs): void;
  setPlayAll(isPlayAll: boolean): void;
  setCaptions(hasCaptions: boolean): void;
  setScope(scope: SceneScope): void;
}

/** What the clock runs for: a move to rest on a stop (its position), or a slider that is held. */
interface Course {
  aim: number | null;
  isScrubbing: boolean;
}

const FREE: Course = { aim: null, isScrubbing: false };

/** What the actions read when they are called. */
interface Now {
  clock: Playhead;
  project: Project;
  stops: readonly ReviewStop[];
  range: SceneRange;
  status: ReviewPlayStatus;
  isReady: boolean;
  /** The stop shown, by its position. */
  index: number;
  sceneId: string | null;
  choices: ReviewChoices;
  setChoices: (change: Partial<ReviewChoices>) => void;
  setCourse: (course: Course) => void;
  /** The scene the controls cover, or the middle one of them. */
  setSceneId: (sceneId: string) => void;
}

/** Rests on the still of a stop. */
function restAt({ clock, stops, setCourse }: Now, index: number): void {
  const stop = stops[index];
  if (!stop) return;
  setCourse(FREE);
  clock.setPlaying(false);
  clock.setTimeSeconds(stop.stillSeconds);
}

/** The author chose this frame: its scene is the one the controls cover. */
function choose(now: Now, index: number): void {
  const stop = now.stops[index];
  if (stop) now.setSceneId(stop.sceneId);
}

function pickAt(now: Now, index: number): void {
  choose(now, index);
  restAt(now, index);
}

/** Plays up to the still of a stop and rests there. */
function moveTo({ clock, stops, setCourse }: Now, index: number): void {
  const stop = stops[index];
  if (!stop) return clock.setPlaying(false);
  setCourse({ aim: index, isScrubbing: false });
  clock.playTo(stop.stillSeconds);
}

/** In a move while playing on, the frame shown is the one the move leaves. */
const isLeaving = ({ status, stops, clock }: Now): boolean => status === 'playing' && !isHeldAt(stops, clock.timeSeconds);

function stepBy(now: Now, by: 1 | -1): void {
  const { index, stops, clock, choices, isReady } = now;
  if (by === -1) return pickAt(now, isLeaving(now) ? index : Math.max(index - 1, 0));
  const next = index + 1;
  if (next >= stops.length || choices.playAs === 'stills' || !isReady) return pickAt(now, Math.min(next, stops.length - 1));
  choose(now, next);
  // A move that is under way goes on; else it starts from the hold before.
  if (!isLeaving(now)) clock.setTimeSeconds(moveStart(stops, next));
  moveTo(now, next);
}

/** Plays on to the end of the scenes covered. */
function playOn({ clock, range, setCourse }: Now): void {
  setCourse(FREE);
  clock.playTo(range.endSeconds);
}

function restartRange(now: Now): void {
  const { clock, range, choices, isReady } = now;
  if (!choices.isPlayAll || !isReady) return restAt(now, range.firstStop);
  clock.setTimeSeconds(range.startSeconds);
  playOn(now);
}

function pause(now: Now): void {
  const { clock, stops, index, choices } = now;
  if (isHeldAt(stops, clock.timeSeconds)) return clock.setPlaying(false);
  // The page never rests between two frames: a move is finished; where none shows, the frame shown stays.
  if (choices.playAs !== 'stills') moveTo(now, index + 1);
  else restAt(now, index);
}

function togglePlay(now: Now): void {
  const { clock, range, status, isReady, index, choices } = now;
  if (!isReady) return;
  if (status === 'playing') return pause(now);
  if (!choices.isPlayAll) return index === range.lastStop ? restAt(now, range.firstStop) : stepBy(now, 1);
  const { timeSeconds } = clock;
  if (timeSeconds >= range.endSeconds - 1e-6 || index < range.firstStop) return restartRange(now);
  playOn(now);
}

function playMoveInto(now: Now): void {
  const { clock, stops, isReady, index } = now;
  if (!isReady || index <= 0) return;
  clock.setTimeSeconds(moveStart(stops, index));
  moveTo(now, index);
}

function scrubTo({ clock, setCourse }: Now, seconds: number): void {
  clock.setPlaying(false);
  clock.setTimeSeconds(seconds);
  setCourse({ aim: null, isScrubbing: true });
}

const playedAs = (project: Project, playAs: PlayAs): Project => (playAs === 'motion' ? motionOnly(project, { keyStaySeconds: KEY_FRAME_STAY_SECONDS }) : project);

/** The author chose how the storyboard plays. When that gives it other times, it rests on the frame shown, whose position is the same in both. */
function choosePlayAs(now: Now, playAs: PlayAs): void {
  const { choices, project, index, status } = now;
  now.setChoices({ playAs, isPlayAsChosen: true });
  if ((playAs === 'motion') !== (choices.playAs === 'motion')) restAt({ ...now, stops: reviewStops(playedAs(project, playAs)) }, index);
  // Without moves the page does not rest in one.
  else if (playAs === 'stills' && status === 'moving') restAt(now, index);
}

/** What *Play* and *Restart* start from: a storyboard has no animation yet, so its moves are simulated, without the waits, unless the author chose how it plays. */
function withMotion(now: Now): Now {
  if (now.choices.isPlayAsChosen || !now.isReady || now.choices.playAs === 'motion') return now;
  const choices: ReviewChoices = { ...now.choices, playAs: 'motion' };
  now.setChoices({ playAs: 'motion' });
  const outline = storylineOutline(playedAs(now.project, 'motion'));
  const stops = stopsOfOutline(outline);
  const range = sceneRange(outline, now.sceneId, choices.scope);
  const isAtEnd = now.clock.timeSeconds >= now.range.endSeconds - 1e-6;
  const timeSeconds = isAtEnd ? range.endSeconds : (stops[now.index]?.stillSeconds ?? 0);
  now.clock.setTimeSeconds(timeSeconds);
  return { ...now, choices, stops, range, clock: { ...now.clock, timeSeconds } };
}

/** The scenes covered go by the frame shown, which rests. */
function cover(now: Now): void {
  pickAt(now, now.index);
}

/**
 * The player of step 4: a story that plays, and that otherwise rests on the still of a key frame. Its moves are
 * simulated from the hints, or it goes from still to still in the same time.
 * It opens on `startFrameId`, else on the first frame. Its actions stay the same while the time runs.
 */
export function useReviewPlayback(project: Project, startFrameId?: string): ReviewPlayback {
  const [choices, setChoices] = useReviewChoices();
  // Stills and the speech timing share one time line.
  const timing: PlayAs = choices.playAs === 'motion' ? 'motion' : 'speech';
  const played = useMemo(() => playedAs(project, timing), [project, timing]);
  const outline = useMemo(() => storylineOutline(played), [played]);
  const stops = useMemo(() => stopsOfOutline(outline), [outline]);
  const durationSeconds = useMemo(() => projectDuration(played), [played]);
  const start = stops.find((stop) => stop.frameId === startFrameId) ?? stops[0];
  const [sceneId, setSceneId] = useState(start?.sceneId ?? null);
  const range = useMemo(() => sceneRange(outline, sceneId, choices.scope), [outline, sceneId, choices.scope]);
  const clock = useStoryClock(null, durationSeconds, start?.stillSeconds ?? 0);
  const isReady = useMapOutlines(project).status === 'ready';
  const [course, setCourse] = useState<Course>(FREE);
  const { aim } = course;
  const status: ReviewPlayStatus = clock.playing ? (aim === null ? 'playing' : 'moving') : course.isScrubbing ? 'scrubbing' : 'still';
  const index = status === 'moving' && aim !== null ? aim : stopIndexAt(stops, clock.timeSeconds);
  const isMoveShown = choices.playAs !== 'stills' || status === 'moving';

  const nowRef = useRef<Now | null>(null);
  nowRef.current = { clock, project, stops, range, status, isReady, index, sceneId, choices, setChoices, setCourse, setSceneId };
  const withNow = useCallback((act: (now: Now) => void) => {
    if (nowRef.current) act(nowRef.current);
  }, []);
  const actions = useMemo(
    () => ({
      pick: (frameId: string) => withNow((now) => pickAt(now, now.stops.findIndex((stop) => stop.frameId === frameId))),
      step: (by: 1 | -1) => withNow((now) => stepBy(now, by)),
      toggle: () => withNow((now) => togglePlay(now.status === 'playing' ? now : withMotion(now))),
      restart: () => withNow((now) => restartRange(withMotion(now))),
      playMove: () => withNow(playMoveInto),
      scrub: (seconds: number) => withNow((now) => scrubTo(now, seconds)),
      settle: () => withNow((now) => now.status === 'scrubbing' && restAt(now, now.index)),
      setPlayAs: (playAs: PlayAs) => withNow((now) => choosePlayAs(now, playAs)),
      setPlayAll: (isPlayAll: boolean) => {
        withNow((now) => now.status === 'playing' && pause(now));
        setChoices({ isPlayAll });
      },
      setCaptions: (hasCaptions: boolean) => setChoices({ hasCaptions }),
      setScope: (scope: SceneScope) => {
        withNow(cover);
        setChoices({ scope });
      },
    }),
    [withNow, setChoices],
  );

  return {
    ...actions,
    project: played,
    outline,
    stops,
    range,
    timeSeconds: clock.timeSeconds,
    stageSeconds: isMoveShown ? clock.timeSeconds : (stops[index]?.stillSeconds ?? clock.timeSeconds),
    isWhole: status === 'still' || !isMoveShown,
    durationSeconds,
    status,
    isReady,
    frameId: stops[index]?.frameId ?? null,
    choices,
  };
}
