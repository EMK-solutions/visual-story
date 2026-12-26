'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  captionAt,
  choiceForTrigger,
  choiceSnapshot,
  directedMove,
  frameAt,
  heldSnapshotId,
  menuForSnapshot,
  motionOnly,
  nextStop,
  projectDuration,
  stillTime,
  stopTime,
  fontIssues,
  fontOf,
  storylineOutline,
  withFont,
  withoutVoice,
  type FontId,
  type OutlineBeat,
  type Project,
} from '@visual-flow/story-core';
import type { FrameOrigin } from '@/lib/frame-origins';
import { Captions } from './Captions';
import { FrameInspector } from './FrameInspector';
import { KeyFrameRail } from './KeyFrameRail';
import { LayoutSwitch } from './LayoutSwitch';
import { MotionOnlySwitch } from './MotionOnlySwitch';
import { isControlBesidePlayer } from './player-keys';
import { PlayerControls } from './PlayerControls';
import { SoundSwitch } from './SoundSwitch';
import { StageMeasuringProvider } from './stage-measuring';
import { Stage } from './Stage';
import { textEditView } from './TextEditPart';
import { TimingSwitch, type TimingSource } from './TimingSwitch';
import { useLayoutChoice, type LayoutChoice } from './use-layout-choice';
import { useMapOutlines } from './use-map-outlines';
import { useMotionOnly } from './use-motion-only';
import { useSoundChoice } from './use-sound-choice';
import { useStoryClock } from './use-story-clock';
import { useTextEdits } from './use-text-edits';
import { useTextFit } from './use-text-fit';
import { backTime, isStill, jumpTime, timeInOther } from './viewer-time';

/** The key frame a viewer is on. */
export interface ViewerPlace {
  /** Null: the story has none. */
  snapshotId: string | null;
  /** Pauses on this key frame, at its first visit; the same function while the story plays. */
  onPick: (snapshotId: string) => void;
  isPlaying: boolean;
}

/**
 * Plays one project: the stage, the storyline strip, and the controls.
 * It starts paused. Play goes to the end, or only to the next key snapshot when "Play all" is off.
 * Its controls and keys wait until the outlines of the story's maps are loaded; a jump on the strip before that keeps its time.
 * With a voice it plays on the voice's time, or on estimated time without sound; `soundUrl` is the recording, and then the clock; `voiceLabel` names it on the timing switch (default "My voice").
 * With `frames`, a rail of its key frames and an inspector of the current one show below the controls.
 * With "Motion only" on, it plays without the waits for the speech: silent, without captions, and without the timing and sound switches.
 * With `layoutAnswer`, the story is laid out again here with the browser measurer, and a switch picks the stored or the measured layout.
 * With `around`, the caller lays out the viewer beside something that shows and picks its key frames.
 * Give it a `key` per project so a new story starts from the beginning.
 */
export function StoryViewer({
  project,
  soundUrl = null,
  voiceLabel,
  frames,
  layoutAnswer,
  editKey,
  around,
}: {
  project: Project;
  soundUrl?: string | null;
  voiceLabel?: string;
  /** How each key snapshot was made, by id; empty when nothing is known. */
  frames?: { origins: ReadonlyMap<string, FrameOrigin> };
  /** The spec v3 answer the stored project was assembled from: the story is laid out again here with the browser measurer, and a switch picks the layout. */
  layoutAnswer?: unknown;
  /** The story's name for its local text edits (`localStorage`); with `layoutAnswer` and `frames`, the inspector can edit its texts. */
  editKey?: string;
  around?: (viewer: ReactNode, place: ViewerPlace) => ReactNode;
}) {
  const [source, setSource] = useState<TimingSource>('voice');
  const [media, setMedia] = useState<HTMLAudioElement | null>(null);
  const [isSoundOn, setSoundOn] = useSoundChoice();
  const [playAll, setPlayAll] = useState(true);
  // The pictures come first; a voice is easier to follow with its words.
  const [captions, setCaptions] = useState(true);
  const [isMotionOnly, setMotionOnly] = useMotionOnly();
  const [menuChoiceByStory, setMenuChoiceByStory] = useState<Record<string, string>>({});
  const [pose, setPose] = useState<{ fromSnapshotId: string; toSnapshotId: string; progress: number } | null>(null);
  const sound = project.voice ? soundUrl : null;
  const isOnVoice = project.voice !== undefined && source === 'voice' && !isMotionOnly;
  const [fontId, setFontId] = useState<FontId | null>(null);
  const shownFont: FontId = fontId ?? fontOf(project.theme).id;
  const edits = useTextEdits(layoutAnswer !== undefined ? (editKey ?? null) : null, layoutAnswer);
  const layout = useLayoutChoice(project, edits.answer, shownFont);
  /** The story in the shown layout, on the chosen time. */
  const played = useMemo(() => withFont(playedAs(layout.base, isMotionOnly, isOnVoice), fontId), [layout.base, isMotionOnly, isOnVoice, fontId]);
  const fontChoice = useMemo(
    () => ({ own: fontOf(project.theme), issues: fontIssues(project), chosen: fontId, onChange: setFontId }),
    [project, fontId],
  );
  const duration = useMemo(() => projectDuration(played), [played]);
  const outline = useMemo(() => storylineOutline(played), [played]);
  const firstStop = outline.stops[0];
  /** Where a paused story starts: on its first picture, so the first step makes a visible move. With a voice before its first word. */
  const openSeconds = !isOnVoice && firstStop?.startSeconds === 0 ? stillTime(firstStop) : 0;
  /** The first step starts here. A first picture with several speech segments opens at its start, but the step does not wait for the rest of them. */
  const leaveSeconds = !isOnVoice && firstStop?.startSeconds === 0 ? stopTime(firstStop) : 0;
  const { timeSeconds, setTimeSeconds, playing, setPlaying, playTo } = useStoryClock(isOnVoice ? media : null, duration, openSeconds);
  const isWaiting = useMapOutlines(project).status !== 'ready';
  const frame = frameAt(played, timeSeconds);
  const heldId = heldSnapshotId(played, timeSeconds);
  const menu = (heldId ? menuForSnapshot(project.story, heldId) : undefined) ?? project.story.menu;
  const menuLive = !playing && !!menu && heldId === menu.snapshotId;
  const menuChoiceId = menu ? (menuChoiceByStory[project.story.id] ?? menu.defaultChoiceId) : undefined;
  const shownSnapshotId = menu?.choices.find((choice) => choice.id === menuChoiceId)?.snapshotId;
  const stagePose =
    menuLive && menu?.presentation === 'rearrange' && (pose || shownSnapshotId)
      ? {
          ...(pose ?? {
            fromSnapshotId: shownSnapshotId ?? menu.snapshotId,
            toSnapshotId: shownSnapshotId ?? menu.snapshotId,
            progress: 1,
          }),
          motion: menu.motion,
        }
      : undefined;
  const frameLabel = frame
    ? frame.parent
      ? `Sub-frame of ${frame.parent.title}: ${frame.snapshot.title}`
      : `Frame: ${frame.snapshot.title}`
    : '';

  const pauseAt = useCallback(
    (seconds: number) => {
      setPose(null);
      setPlaying(false);
      setTimeSeconds(seconds);
    },
    [setPlaying, setTimeSeconds],
  );

  const keyStops = useMemo(() => outline.stops.filter((stop) => stop.isStop), [outline]);
  const currentKey = currentStopIndex(keyStops, timeSeconds);
  const currentSnapshotId = keyStops[currentKey]?.snapshotId ?? null;
  const stageRoot = useRef<HTMLDivElement>(null);
  /** Paused on a finished picture: texts are drawn whole, and the text fit may be checked once the stage draws (no map loading). */
  const isAtStill = !playing && isStill(outline, timeSeconds);
  const textFit = useTextFit(stageRoot, { layout: layout.shown, snapshotId: currentSnapshotId, font: shownFont, edition: edits.revision });
  const checkedRevision = useRef(0);
  const canCheck = isAtStill && !isWaiting;
  // The drift check runs by itself once per change the author made, on a paused still in the layout made here.
  useEffect(() => {
    if (!frames || edits.appliedAt === null || edits.revision === checkedRevision.current) return;
    if (layout.shown !== 'measured' || layout.isRefreshing || !canCheck || textFit.isChecking) return;
    checkedRevision.current = edits.revision;
    textFit.check();
  }, [frames, edits.appliedAt, edits.revision, layout.shown, layout.isRefreshing, canCheck, textFit]);
  // The rail's stills are drawn after the stage and the inspector (a deferred render), and a pick keeps one handler.
  const railProject = useDeferredValue(played);
  const railStops = useDeferredValue(keyStops);
  const pickKey = useRef((index: number) => pauseAt(jumpTime(keyStops[index], playAll)));
  useEffect(() => {
    pickKey.current = (index: number) => pauseAt(jumpTime(keyStops[index], playAll));
  });
  const onPick = useCallback((index: number) => pickKey.current(index), []);
  const onPickSnapshot = useCallback(
    (snapshotId: string) => {
      const index = keyStops.findIndex((stop) => stop.snapshotId === snapshotId);
      if (index >= 0) onPick(index);
    },
    [keyStops, onPick],
  );

  const stepForward = useCallback(() => {
    const from = timeSeconds === openSeconds ? leaveSeconds : timeSeconds;
    const stop = nextStop(outline, from);
    setPose(null);
    if (from !== timeSeconds) setTimeSeconds(from);
    if (stop) playTo(stopTime(stop));
    else playTo(duration);
  }, [outline, timeSeconds, openSeconds, leaveSeconds, setTimeSeconds, playTo, duration]);

  const stepBack = useCallback(() => {
    const back = backTime(outline, timeSeconds);
    if (back !== null) pauseAt(back);
  }, [outline, timeSeconds, pauseAt]);

  const returnToStart = useCallback(() => {
    setPose(null);
    setTimeSeconds(playAll ? 0 : openSeconds);
    setPlaying(playAll);
  }, [playAll, openSeconds, setPlaying, setTimeSeconds]);

  const togglePlay = useCallback(() => {
    if (playing) setPlaying(false);
    else if (timeSeconds >= duration) returnToStart();
    else if (playAll) setPlaying(true);
    else stepForward();
  }, [playAll, playing, stepForward, returnToStart, timeSeconds, duration, setPlaying]);

  useEffect(() => {
    if (isWaiting) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      // A menu of the left panel has used the key.
      if (event.defaultPrevented || (event.key === ' ' && isControlBesidePlayer(target))) return;
      // Space on a section header opens or closes it.
      if (event.key === ' ' && target instanceof Element && target.closest('summary')) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') stepForward();
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') stepBack();
      else if (event.key === ' ') togglePlay();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isWaiting, stepForward, stepBack, togglePlay]);

  useEffect(() => {
    if (!pose || pose.progress >= 1 || pose.fromSnapshotId === pose.toSnapshotId) return;
    const durationSeconds = directedMove(project.story, pose.fromSnapshotId, pose.toSnapshotId).durationSeconds;
    let handle = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 1000 / durationSeconds);
      setPose((current) => (current ? { ...current, progress } : current));
      if (progress < 1) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [pose?.fromSnapshotId, pose?.toSnapshotId, project]);

  function restart() {
    setMenuChoiceByStory((current) => {
      const next = { ...current };
      delete next[project.story.id];
      return next;
    });
    returnToStart();
  }

  /** The other timing shows the same picture, paused. */
  function changeTiming(next: TimingSource) {
    if (next === source) return;
    const other = storylineOutline(playedAs(project, isMotionOnly, next === 'voice'));
    pauseAt(timeInOther(outline, other, timeSeconds, playAll));
    setSource(next);
  }

  /** The other layout shows the same picture, paused: beat ids are the same in both. */
  function changeLayout(next: LayoutChoice) {
    if (next === layout.choice) return;
    const nextBase = layout.baseFor(next);
    const other = storylineOutline(playedAs(nextBase, isMotionOnly, isOnVoice));
    pauseAt(timeInOther(outline, other, timeSeconds, playAll));
    layout.setChoice(next);
  }

  /** With or without the waits, the same picture shows, paused: beat ids are the same in both. */
  function changeMotionOnly(next: boolean) {
    const nextOnVoice = !next && project.voice !== undefined && source === 'voice';
    const other = storylineOutline(playedAs(layout.base, next, nextOnVoice));
    pauseAt(timeInOther(outline, other, timeSeconds, playAll));
    setMotionOnly(next);
  }

  function showElement(elementId: string) {
    if (!menuLive || !menu) return;
    const choice = choiceForTrigger(menu, elementId);
    if (!choice) return;
    if (menu.presentation === 'rearrange' && choice.snapshotId) {
      const from = pose ? pose.toSnapshotId : (shownSnapshotId ?? menu.snapshotId);
      const toSnapshotId = choiceSnapshot(choice, from) ?? choice.snapshotId;
      setPose({ fromSnapshotId: from, toSnapshotId, progress: 0 });
    }
    setMenuChoiceByStory((current) => ({ ...current, [project.story.id]: choice.id }));
  }

  const viewer = (
    <>
      <div ref={stageRoot} className="contents" data-testid="viewer-stage">
        <Stage
          project={played}
          timeSeconds={timeSeconds}
          menu={menuLive ? menu : undefined}
          menuChoiceId={menuLive ? menuChoiceId : undefined}
          pose={stagePose}
          onSelect={showElement}
          wholeText={isAtStill}
        />
      </div>
      {/* With "Motion only" there are no words: the band stays empty, so the controls below keep their place. */}
      {captions ? <Captions caption={captionAt(played, timeSeconds)} /> : null}
      <PlayerControls
        outline={outline}
        onJump={(stop) => pauseAt(jumpTime(stop, playAll))}
        onSeek={pauseAt}
        timeSeconds={timeSeconds}
        durationSeconds={duration}
        isPlaying={playing}
        isPlayAll={playAll}
        hasCaptions={captions}
        isCaptionsDisabled={isMotionOnly}
        isWaiting={isWaiting}
        onPlayAllChange={(next) => {
          setPlayAll(next);
          setPlaying(false);
        }}
        onBack={stepBack}
        onPlayOrPause={togglePlay}
        onForward={stepForward}
        onRestart={restart}
        onCaptionsChange={setCaptions}
      >
        <MotionOnlySwitch isOn={isMotionOnly} onChange={changeMotionOnly} />
        {project.voice && !isMotionOnly ? <TimingSwitch source={source} hasSound={sound !== null} onChange={changeTiming} voiceLabel={voiceLabel} /> : null}
        {sound !== null && isOnVoice ? <SoundSwitch isOn={isSoundOn} onChange={setSoundOn} /> : null}
        {layout.hasSource ? <LayoutSwitch choice={layout.choice} measured={layout.measured} onChange={changeLayout} edits={edits.count} isRefreshing={layout.isRefreshing} /> : null}
      </PlayerControls>
      {sound !== null ? <audio ref={setMedia} src={sound} preload="auto" muted={!isSoundOn} hidden data-testid="story-sound" /> : null}
      <p data-testid="frame" className="text-sm text-slate-600">
        {frameLabel}
      </p>
      {frames ? (
        <>
          <KeyFrameRail project={railProject} stops={railStops} timeOf={stopTime} currentIndex={currentKey} onPick={onPick} />
          <FrameInspector
            project={played}
            snapshotId={currentSnapshotId}
            origin={frames.origins.get(currentSnapshotId ?? '')}
            font={fontChoice}
            fit={{ ...textFit, layout: layout.shown, hasMeasured: layout.hasSource && layout.measured.status !== 'failed', canCheck: canCheck && !layout.isRefreshing }}
            texts={textEditView(edits, layout)}
          />
        </>
      ) : null}
      {menuLive ? (
        <p data-testid="menu-hint" className="text-sm text-slate-500">
          {menu?.presentation === 'rearrange'
            ? 'Paused on the last frame. Choose a card on the left. It travels into the content, and the note slides back.'
            : 'Paused on the last frame. Choose an item on the left. The picture stays, and the note on the right changes.'}
        </p>
      ) : null}
    </>
  );
  return <StageMeasuringProvider measuring={layout.measuring}>{around ? around(viewer, { snapshotId: currentSnapshotId, onPick: onPickSnapshot, isPlaying: playing }) : viewer}</StageMeasuringProvider>;
}

/** The project a base plays as: without its waits, on its voice, or on estimated time. */
function playedAs(base: Project, isMotionOnly: boolean, isOnVoice: boolean): Project {
  if (isMotionOnly) return motionOnly(base);
  return isOnVoice ? base : withoutVoice(base);
}

/** The key frame the playhead is on or has passed last; the first before it reaches one. */
function currentStopIndex(stops: readonly OutlineBeat[], timeSeconds: number): number {
  let current = 0;
  stops.forEach((stop, index) => {
    if ((stop.enterSeconds ?? stop.startSeconds) <= timeSeconds + 1e-6) current = index;
  });
  return current;
}
