'use client';

import { memo, useEffect, useRef, type KeyboardEvent } from 'react';
import { stopTime, type Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { nextIndex, type StripFrame } from './frame-strip';

export type CommentMark = 'saved' | 'draft';

interface FrameStripProps {
  project: Project;
  frames: StripFrame[];
  /** Index of the frame shown large. */
  selected: number;
  lines: Record<string, string>;
  /** Frames with a saved or unsaved comment, by label. */
  marks: Record<string, CommentMark | undefined>;
  /** Id of the large frame the thumbnails control. */
  panelId: string;
  onSelect: (index: number) => void;
}

const MARK_LOOK: Record<CommentMark, { title: string; className: string }> = {
  saved: { title: 'Has a comment', className: 'bg-amber-500' },
  draft: { title: 'Comment not saved', className: 'border-2 border-amber-500 bg-white' },
};

/** The frames of one key snapshot as a row of thumbnails; the chosen one shows large above. */
export function FrameStrip({ project, frames, selected, lines, marks, panelId, onSelect }: FrameStripProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Scrolls the row only: `scrollIntoView` would also move the page.
  useEffect(() => {
    const list = listRef.current;
    const tab = list?.children[selected];
    if (!list || !(tab instanceof HTMLElement)) return;
    const left = tab.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft) list.scrollLeft = left;
    else if (left + tab.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left + tab.offsetWidth - list.clientWidth;
  }, [selected, frames.length]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = nextIndex(event.key, selected, frames.length);
    if (next === null) return;
    event.preventDefault();
    onSelect(next);
    const tab = listRef.current?.children[next];
    if (tab instanceof HTMLElement) tab.focus({ preventScroll: true });
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Frames leading to this key snapshot"
      data-testid="frame-strip"
      onKeyDown={onKeyDown}
      className="storyboard-strip flex gap-2 overflow-x-auto p-1"
    >
      {frames.map((frame, index) => {
        const isSelected = index === selected;
        const isKey = !frame.step;
        const line = lines[frame.beat.beatId] ?? '';
        const mark = marks[frame.label];
        return (
          <button
            key={frame.beat.beatId}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={panelId}
            aria-label={`${isKey ? 'Key snapshot' : 'Interim snapshot'} ${frame.label}${mark ? `, ${MARK_LOOK[mark].title.toLowerCase()}` : ''}`}
            tabIndex={isSelected ? 0 : -1}
            title={line || frame.beat.title}
            data-testid="frame-thumbnail"
            onClick={() => onSelect(index)}
            className={`storyboard-thumbnail flex w-36 shrink-0 flex-col gap-1 rounded-md p-1 text-left ring-2 ${
              isSelected ? 'bg-slate-100 ring-slate-900' : 'ring-transparent hover:ring-slate-300'
            }`}
          >
            <span aria-hidden className="storyboard-still pointer-events-none block w-full overflow-hidden rounded">
              <ThumbnailStill project={project} timeSeconds={stopTime(frame.beat)} />
            </span>
            <span className="flex w-full items-center gap-1 text-xs text-slate-600">
              <span className="font-semibold">{frame.label}</span>
              {isKey ? <span className="rounded bg-slate-900 px-1 text-[10px] text-white">Key</span> : null}
              <span className="storyboard-thumbnail-line min-w-0 flex-1 truncate">{line}</span>
              {mark ? <span title={MARK_LOOK[mark].title} className={`h-2.5 w-2.5 shrink-0 rounded-full ${MARK_LOOK[mark].className}`} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Drawn once per project, so selecting a frame or typing a comment does not redraw every thumbnail. */
const ThumbnailStill = memo(function ThumbnailStill({ project, timeSeconds }: { project: Project; timeSeconds: number }) {
  return <Stage project={project} timeSeconds={timeSeconds} wholeText />;
});
