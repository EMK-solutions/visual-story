'use client';

import { useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { captionAt } from '@visual-flow/story-core';
import { Captions } from '../Captions';
import { PlayerControls } from '../PlayerControls';
import { SCENE_SCOPES } from '../scene-range';
import { SegmentedSwitch } from '../SegmentedSwitch';
import { SoundSwitch } from '../SoundSwitch';
import { Stage } from '../Stage';
import { useSoundChoice } from '../use-sound-choice';
import { keepTabInside } from './focus-trap';
import { makeRestInert } from './inert-rest';
import type { FrameView } from './storyboard-view';
import { playAsOptions } from './use-review-choices';
import type { ReviewPlayback } from './use-review-playback';

export interface ReviewFrameProps {
  /** An animated draft: *Play as* does not call its moves simulated. */
  isAnimated?: boolean;
  /** All key frames in story order, for their labels. */
  frames: readonly FrameView[];
  playback: ReviewPlayback;
  isEnlarged: boolean;
  onEnlarge: (isEnlarged: boolean) => void;
  /** Drawn over the picture, in a box that is exactly the picture. */
  children?: ReactNode;
  /** One row between the title and the picture. */
  bar?: ReactNode;
  /** Before *Close*. */
  headAction?: ReactNode;
  /** Placed in the section, over the room of the picture but not in it. */
  popup?: ReactNode;
  /** One line below the controls, there while the story plays with its voice. */
  voiceNotice?: ReactNode;
}

const FRAME = 'flex min-h-0 min-w-0 flex-col gap-2';
const ENLARGED = 'review-enlarged fixed inset-0 z-50 bg-stone-200 p-4';

/** The title of the frame shown, with *Enlarge* or *Close*. */
function FrameHead({ title, isEnlarged, onEnlarge, button, action }: { title: string; isEnlarged: boolean; onEnlarge: (isEnlarged: boolean) => void; button: Ref<HTMLButtonElement>; action: ReactNode }) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-3">
      <h2 title={title} className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">
        {title}
      </h2>
      {action}
      <button ref={button} type="button" onClick={() => onEnlarge(!isEnlarged)} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50">
        <span aria-hidden>{isEnlarged ? '✕ ' : '⤢ '}</span>
        {isEnlarged ? 'Close' : 'Enlarge'}
      </button>
    </div>
  );
}

const FRAME_STEPS = { back: 'Previous frame', on: 'Next frame' } as const;

/** The player's controls, for a storyboard: its frames by their names, simulated moves, and the scenes they cover. */
function FrameControls({ playback, labels, playButton, isAnimated }: { playback: ReviewPlayback; labels: ReadonlyMap<string, string>; playButton: Ref<HTMLButtonElement>; isAnimated: boolean }) {
  const { choices, frameId } = playback;
  const [isSoundOn, setSoundOn] = useSoundChoice();
  const frames = useMemo(() => ({ labels, currentId: frameId }), [labels, frameId]);
  return (
    <PlayerControls
      outline={playback.outline}
      range={playback.range}
      frames={frames}
      timeSeconds={playback.timeSeconds}
      durationSeconds={playback.durationSeconds}
      isPlaying={playback.status === 'playing'}
      isPlayAll={choices.isPlayAll}
      hasCaptions={choices.hasCaptions}
      isCaptionsDisabled={choices.playAs === 'motion'}
      isWaiting={!playback.isReady}
      stepNames={FRAME_STEPS}
      playButton={playButton}
      onJump={(stop) => playback.pick(stop.snapshotId)}
      onSeek={playback.scrub}
      onSettle={playback.settle}
      onPlayAllChange={playback.setPlayAll}
      onBack={() => playback.step(-1)}
      onPlayOrPause={playback.toggle}
      onForward={() => playback.step(1)}
      onRestart={playback.restart}
      onCaptionsChange={playback.setCaptions}
    >
      <span className="flex items-center gap-2 text-sm">
        <span aria-hidden>Play as</span>
        <SegmentedSwitch name="Play as" options={playAsOptions(playback.hasVoice, isAnimated)} value={choices.playAs} onChange={playback.setPlayAs} />
      </span>
      {choices.playAs === 'voice' && <SoundSwitch isOn={isSoundOn} onChange={setSoundOn} />}
      <SegmentedSwitch name="Scenes in the time line" options={SCENE_SCOPES} value={choices.scope} onChange={playback.setScope} />
    </PlayerControls>
  );
}

/** While enlarged nothing behind the frame can be reached, and the focus starts on *Play* (on *Close* until the story can play). */
function useEnlargedFocus(isEnlarged: boolean) {
  const section = useRef<HTMLElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isEnlarged || !section.current) return;
    (play.current?.disabled ? close : play).current?.focus();
    return makeRestInert(section.current);
  }, [isEnlarged]);
  return { section, play, close };
}

/**
 * The large frame of step 4, which is also the player. Enlarged it covers the page; the same
 * elements stay mounted, so the time, the focus and the picture are kept.
 */
export function ReviewFrame({ frames, playback, isEnlarged, onEnlarge, children, bar, headAction, popup, voiceNotice, isAnimated = false }: ReviewFrameProps) {
  const { project, timeSeconds, stageSeconds, isWhole, frameId, choices } = playback;
  const { section, play, close } = useEnlargedFocus(isEnlarged);
  const labels = useMemo(() => new Map(frames.map((frame) => [frame.snapshotId, `${frame.label} ${frame.title}`])), [frames]);
  const title = (frameId === null ? undefined : labels.get(frameId)) ?? '';
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => keepTabInside(event, event.currentTarget);
  return (
    <section
      ref={section}
      aria-label={isEnlarged ? 'Frame, enlarged' : 'Frame'}
      role={isEnlarged ? 'dialog' : undefined}
      aria-modal={isEnlarged ? true : undefined}
      onKeyDown={isEnlarged ? onKeyDown : undefined}
      className={`${FRAME} ${isEnlarged ? ENLARGED : 'relative'}`}
    >
      <FrameHead title={title} isEnlarged={isEnlarged} onEnlarge={onEnlarge} button={close} action={headAction} />
      {bar}
      <div className="review-room min-h-0 flex-1">
        <div className="review-picture">
          <div role="img" aria-label={`Frame ${title}`}>
            <Stage project={project} timeSeconds={stageSeconds} wholeText={isWhole} />
          </div>
          {children}
        </div>
      </div>
      {popup}
      {choices.hasCaptions && <Captions caption={captionAt(project, timeSeconds)} />}
      <FrameControls playback={playback} labels={labels} playButton={play} isAnimated={isAnimated} />
      {choices.playAs === 'voice' && voiceNotice}
    </section>
  );
}
