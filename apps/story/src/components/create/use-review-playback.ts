'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motionOnly, projectDuration, storylineOutline, type Project, type StorylineOutline } from '@visual-flow/story-core';
import { sceneRange, type SceneRange, type SceneScope } from '../scene-range';
import { useMapOutlines } from '../use-map-outlines';
import type { Playhead } from '../use-playhead';
import { useStoryClock } from '../use-story-clock';
import { KEY_FRAME_STAY_SECONDS } from './review-config';
import { isHeldAt, moveStart, reviewOutline, reviewStops, stopIndexAt, stopsOfOutline, type ReviewStop } from './review-time';
import { playAsOf, useReviewChoices, type PlayAs, type ReviewChoices } from './use-review-choices';
import { voicePlay } from './voice-play';

/** still: rests on a frame. playing: plays on. moving: plays one move to its end and rests there. scrubbing: the slider is held. */
export type ReviewPlayStatus = 'still' | 'playing' | 'moving' | 'scrubbing';

/** The voice of a version, for *With voice*. */
export interface PlaybackVoice {
  /** The project with its voice. */
  project: Project;
  /** The sound, which is the clock; null: silent, on the times of the voice. */
  media: HTMLMediaElement | null;
  /** The sound is there, or it is known that it will not come. */
  isReady: boolean;
}

export interface ReviewPlayback {
  /** The story as it plays: *With voice* on the words of the voice, with *Motion only* without the waits for its speech. */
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
  /** The maps of the story are loaded, and *With voice* its sound; before that nothing plays. */
  isReady: boolean;
  /** The version has a voice, whether it plays with it or not. */
  hasVoice: boolean;
  /** The frame shown. In a move that will rest, and with a voice in every move: the frame it leads to. In another move while playing on: the frame it leaves. */
  frameId: string | null;
  choices: ReviewChoices;
  pick(frameId: string): void;
  step(by: 1 | -1): void;
  /** Plays or pauses. Without a voice, playing turns to *Motion only* until the author has chosen how it plays. */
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
  /** Where *Play* stops by itself; null after anything else moved or stopped the story. */
  endSeconds: number | null;
}

const FREE: Course = { aim: null, isScrubbing: false, endSeconds: null };
const TOLERANCE = 1e-6;

/** What the actions read when they are called. */
interface Now {
  clock: Playhead;
  /** Without a voice. */
  project: Project;
  voice: PlaybackVoice | null;
  stops: readonly ReviewStop[];
  range: SceneRange;
  durationSeconds: number;
  status: ReviewPlayStatus;
  isReady: boolean;
  course: Course;
  /** The stop shown, by its position. */
  index: number;
  sceneId: string | null;
  choices: ReviewChoices;
  /** An animated draft plays its own moves. */
  isAnimated: boolean;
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
  setCourse({ ...FREE, aim: index });
  clock.playTo(stop.stillSeconds);
}

/** In a move while playing on, the frame shown is the one the move leaves; with a voice it is the next one, whose words are said. */
const isLeaving = ({ status, stops, clock, choices }: Now): boolean => status === 'playing' && choices.playAs !== 'voice' && !isHeldAt(stops, clock.timeSeconds);

function stepBy(now: Now, by: 1 | -1): void {
  const { index, stops, clock, choices, isReady } = now;
  if (by === -1) return pickAt(now, isLeaving(now) ? index : Math.max(index - 1, 0));
  const next = index + 1;
  const isMoveLess = choices.playAs === 'stills' || choices.playAs === 'voice';
  if (next >= stops.length || isMoveLess || !isReady) return pickAt(now, Math.min(next, stops.length - 1));
  choose(now, next);
  // A move that is under way goes on; else it starts from the hold before.
  if (!isLeaving(now)) clock.setTimeSeconds(moveStart(stops, next));
  moveTo(now, next);
}

/** Plays on to a moment, else to the end of the scenes covered. */
function playOn({ clock, range, setCourse }: Now, endSeconds = range.endSeconds): void {
  setCourse({ ...FREE, endSeconds });
  clock.playTo(endSeconds);
}

function restartRange(now: Now): void {
  const { clock, range, choices, isReady } = now;
  if (!choices.isPlayAll || !isReady) return restAt(now, range.firstStop);
  clock.setTimeSeconds(range.startSeconds);
  playOn(now);
}

/** Rests on the frame a move leads to. */
function restOnComing(now: Now): void {
  const { clock, stops, range, index } = now;
  const coming = stops.findIndex((stop) => stop.startSeconds > clock.timeSeconds);
  restAt(now, coming >= 0 && coming <= range.lastStop ? coming : index);
}

/** Stops the sound at once. Where a picture stands it stays there; in a move it rests on the frame that was coming. */
function pauseVoice(now: Now): void {
  const { clock, stops, setCourse } = now;
  const { timeSeconds } = clock;
  if (!isHeldAt(stops, timeSeconds)) return restOnComing(now);
  setCourse(FREE);
  clock.setPlaying(false);
  // The sound may be a little further than the picture drawn, already in the next move.
  clock.setTimeSeconds(timeSeconds);
}

/** After the clock has stopped. A key of the keyboard for sounds stops it anywhere: in a move it rests on the frame that was coming. */
function afterStop(now: Now): void {
  const { clock, stops, course, durationSeconds, setCourse } = now;
  const { timeSeconds } = clock;
  if (clock.playing || course.isScrubbing) return;
  const isAtEnd = timeSeconds >= durationSeconds - TOLERANCE || (course.endSeconds !== null && Math.abs(timeSeconds - course.endSeconds) <= TOLERANCE);
  if (!isAtEnd && !isHeldAt(stops, timeSeconds)) restOnComing(now);
  // The move has ended: what plays next does not lead to its frame.
  else if (course.aim !== null) setCourse(FREE);
}

function pause(now: Now): void {
  const { clock, stops, index, choices } = now;
  if (choices.playAs === 'voice') return pauseVoice(now);
  if (isHeldAt(stops, clock.timeSeconds)) return clock.setPlaying(false);
  // The page never rests between two frames: a move is finished; where none shows, the frame shown stays.
  if (choices.playAs !== 'stills') moveTo(now, index + 1);
  else restAt(now, index);
}

function playVoice(now: Now): void {
  const { clock, stops, index, range, choices, course } = now;
  const { timeSeconds } = clock;
  const isSaid = course.endSeconds !== null && Math.abs(timeSeconds - course.endSeconds) <= TOLERANCE;
  const next = voicePlay({ stops, index, timeSeconds, range, isPlayAll: choices.isPlayAll, isSaid });
  if (next.kind === 'rest') return restAt(now, next.index);
  if (next.fromSeconds !== timeSeconds) clock.setTimeSeconds(next.fromSeconds);
  playOn(now, next.toSeconds);
}

/** The first frame covered rests whole, though its reveal has not played: *Play* starts with its first step. */
function isBeforeReveal({ clock, stops, range, index }: Now): boolean {
  const stop = stops[index];
  return index === range.firstStop && stop?.leadSeconds !== undefined && Math.abs(clock.timeSeconds - stop.stillSeconds) <= TOLERANCE;
}

function togglePlay(now: Now): void {
  const { clock, range, status, isReady, index, choices } = now;
  if (!isReady) return;
  if (status === 'playing') return pause(now);
  if (choices.playAs === 'voice') return playVoice(now);
  if (!choices.isPlayAll) return index === range.lastStop ? restAt(now, range.firstStop) : stepBy(now, 1);
  const { timeSeconds } = clock;
  if (timeSeconds >= range.endSeconds - TOLERANCE || index < range.firstStop || isBeforeReveal(now)) return restartRange(now);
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
  setCourse({ ...FREE, isScrubbing: true });
}

/** The time line of a way to play. Stills and the speech timing share one. */
type Timing = Exclude<PlayAs, 'stills'>;
const timingOf = (playAs: PlayAs): Timing => (playAs === 'stills' ? 'speech' : playAs);

function playedAs(project: Project, voiced: Project | undefined, timing: Timing): Project {
  if (timing === 'voice') return voiced ?? project;
  return timing === 'motion' ? motionOnly(project, { keyStaySeconds: KEY_FRAME_STAY_SECONDS }) : project;
}

/** The author chose how the storyboard plays. When that gives it other times, it rests on the frame shown, whose position is the same in both. */
function choosePlayAs(now: Now, playAs: PlayAs): void {
  const { choices, project, voice, index, status } = now;
  now.setChoices({ playAs, isPlayAsChosen: true });
  const timing = timingOf(playAs);
  if (timing !== timingOf(choices.playAs)) restAt({ ...now, stops: reviewStops(playedAs(project, voice?.project, timing)) }, index);
  // Without moves the page does not rest in one.
  else if (playAs === 'stills' && status === 'moving') restAt(now, index);
}

/** What *Play* and *Restart* start from: a draft has its own moves. A storyboard has no animation yet, so its moves are simulated, without the waits, unless it has a voice or the author chose how it plays. */
function withMotion(now: Now): Now {
  const { isPlayAsChosen, playAs } = now.choices;
  if (now.isAnimated || isPlayAsChosen || !now.isReady || playAs === 'motion' || playAs === 'voice') return now;
  const choices: ReviewChoices = { ...now.choices, playAs: 'motion' };
  now.setChoices({ playAs: 'motion' });
  const outline = storylineOutline(playedAs(now.project, undefined, 'motion'));
  const stops = stopsOfOutline(outline);
  const range = sceneRange(outline, now.sceneId, choices.scope);
  const isAtEnd = now.clock.timeSeconds >= now.range.endSeconds - TOLERANCE;
  const timeSeconds = isAtEnd ? range.endSeconds : (stops[now.index]?.stillSeconds ?? 0);
  now.clock.setTimeSeconds(timeSeconds);
  return { ...now, choices, stops, range, clock: { ...now.clock, timeSeconds } };
}

/** The scenes covered go by the frame shown, which rests. */
function cover(now: Now): void {
  pickAt(now, now.index);
}

/** The story as it plays, on the time line of the way chosen. */
function useTimeLine(project: Project, voiced: Project | undefined, timing: Timing) {
  const played = useMemo(() => playedAs(project, voiced, timing), [project, voiced, timing]);
  return useMemo(() => {
    const outline = reviewOutline(played);
    return { played, outline, stops: stopsOfOutline(outline), durationSeconds: projectDuration(played) };
  }, [played]);
}

type WithNow = (act: (now: Now) => void) => void;

/** What the author can do; the same functions while the time runs. */
function useActions(withNow: WithNow, setChoices: Now['setChoices']) {
  return useMemo(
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
}

/** What happens to the player without the author: its sound is asked for again, or its clock has stopped. */
function useStops(withNow: WithNow, isReady: boolean, { playing, timeSeconds }: Playhead, course: Course): void {
  // The sound is asked for again while the story plays silently: it waits on the frame shown.
  useEffect(() => {
    if (!isReady) withNow((now) => now.clock.playing && restAt(now, now.index));
  }, [isReady, withNow]);
  useEffect(() => {
    if (!playing) withNow(afterStop);
  }, [withNow, playing, timeSeconds, course]);
}

function statusOf({ playing }: Playhead, { aim, isScrubbing }: Course): ReviewPlayStatus {
  if (playing) return aim === null ? 'playing' : 'moving';
  return isScrubbing ? 'scrubbing' : 'still';
}

/** The choices as this version plays, with or without a voice. */
function useChoicesFor(hasVoice: boolean, isAnimated: boolean): ReturnType<typeof useReviewChoices> {
  const [chosen, setChoices] = useReviewChoices();
  const choices = useMemo(() => ({ ...chosen, playAs: playAsOf(chosen, hasVoice, isAnimated) }), [chosen, hasVoice, isAnimated]);
  return [choices, setChoices];
}

/**
 * The player of step 4: a story that plays, and that otherwise rests on the still of a key frame. Its moves are
 * simulated from the hints, or it goes from still to still in the same time. With a voice it plays that, on its words.
 * It opens on `startFrameId`, else on the first frame. Its actions stay the same while the time runs.
 */
export function useReviewPlayback(project: Project, startFrameId?: string, voice: PlaybackVoice | null = null, isAnimated = false): ReviewPlayback {
  const hasVoice = voice !== null;
  const [choices, setChoices] = useChoicesFor(hasVoice, isAnimated);
  const isWithVoice = choices.playAs === 'voice';
  const { played, outline, stops, durationSeconds } = useTimeLine(project, voice?.project, timingOf(choices.playAs));
  const start = stops.find((stop) => stop.frameId === startFrameId) ?? stops[0];
  const [sceneId, setSceneId] = useState(start?.sceneId ?? null);
  const range = useMemo(() => sceneRange(outline, sceneId, choices.scope), [outline, sceneId, choices.scope]);
  const clock = useStoryClock(isWithVoice && voice ? voice.media : null, durationSeconds, start?.stillSeconds ?? 0);
  const areMapsReady = useMapOutlines(project).status === 'ready';
  const isReady = areMapsReady && (!isWithVoice || voice?.isReady === true);
  const [course, setCourse] = useState<Course>(FREE);
  const status = statusOf(clock, course);
  const index = status === 'moving' && course.aim !== null ? course.aim : stopIndexAt(stops, clock.timeSeconds);
  const isMoveShown = choices.playAs !== 'stills' || status === 'moving';

  const nowRef = useRef<Now | null>(null);
  nowRef.current = { clock, project, voice, stops, range, durationSeconds, status, isReady, course, index, sceneId, choices, isAnimated, setChoices, setCourse, setSceneId };
  const withNow = useCallback<WithNow>((act) => {
    if (nowRef.current) act(nowRef.current);
  }, []);
  useStops(withNow, isReady, clock, course);

  return {
    ...useActions(withNow, setChoices),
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
    hasVoice,
    frameId: stops[index]?.frameId ?? null,
    choices,
  };
}
