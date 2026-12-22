'use client';

import { useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { captionAt, type Project } from '@visual-flow/story-core';
import { Captions } from '../Captions';
import { Stage } from '../Stage';
import { keepTabInside } from './focus-trap';
import { makeRestInert } from './inert-rest';
import { ReviewControls } from './ReviewControls';
import type { FrameView } from './storyboard-view';
import type { ReviewPlayback } from './use-review-playback';

export interface ReviewFrameProps {
  project: Project;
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
export function ReviewFrame({ project, frames, playback, isEnlarged, onEnlarge, children, bar, headAction, popup }: ReviewFrameProps) {
  const { timeSeconds, status, frameId } = playback;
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
      className={isEnlarged ? `${FRAME} ${ENLARGED}` : FRAME}
    >
      <FrameHead title={title} isEnlarged={isEnlarged} onEnlarge={onEnlarge} button={close} action={headAction} />
      {bar}
      <div className="review-room min-h-0 flex-1">
        <div className="review-picture">
          <div role="img" aria-label={`Frame ${title}`}>
            <Stage project={project} timeSeconds={timeSeconds} wholeText={status === 'still'} />
          </div>
          {children}
        </div>
      </div>
      {popup}
      <Captions caption={captionAt(project, timeSeconds)} />
      <ReviewControls playback={playback} labels={labels} playButton={play} />
    </section>
  );
}
