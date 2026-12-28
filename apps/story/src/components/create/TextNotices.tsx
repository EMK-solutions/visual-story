'use client';

import { useId, useState } from 'react';
import { frameRanges } from './reach-words';
import type { FrameView, StoryboardView } from './storyboard-view';
import type { SelectedText } from './use-text-editing';

export interface TextNoticesProps {
  view: StoryboardView;
  selected: SelectedText;
  isLocked: boolean;
  isApproved: (frameId: string) => boolean;
  onOpen: (frameId: string) => void;
}

const framesWord = (ids: readonly string[]): string => (ids.length === 1 ? 'frame' : 'frames');

/** 'Also changes frames 1.3 and 1.4', 'Changes all 4 copies made from this template, also in frame 2.1'; null: it changes this text only. */
export function reachWords(view: StoryboardView, { otherFrames, copies, hasOwnWords }: SelectedText['reach'], hasStyle: boolean): string | null {
  const frames = otherFrames.length === 0 ? '' : `${framesWord(otherFrames)} ${frameRanges(view, otherFrames)}`;
  if (copies <= 1) return frames === '' ? null : `Also changes ${frames}.`;
  const all = `all ${copies} copies made from this template${frames === '' ? '' : `, also in ${frames}`}`;
  if (!hasOwnWords) return `Changes ${all}.`;
  return hasStyle ? `Size, style and place change ${all}. The words change only here.` : null;
}

/** ⚠ How far an edit reaches; a press lists the frames, the approved ones named, each a way to see it. */
export function ReachWarning({ view, selected: { reach, text }, isApproved, onOpen }: Omit<TextNoticesProps, 'isLocked'>) {
  const [isOpen, setOpen] = useState(false);
  const listId = useId();
  const words = reachWords(view, reach, text.style !== null);
  if (words === null) return null;
  const frames = view.scenes.flatMap((scene) => scene.frames).filter(({ snapshotId }) => reach.otherFrames.includes(snapshotId));
  const line = (
    <>
      <span aria-hidden>⚠ </span>
      {words}
    </>
  );
  if (frames.length === 0) return <p className="text-xs text-amber-800">{line}</p>;
  return (
    <div className="text-xs text-amber-800">
      <button type="button" aria-expanded={isOpen} aria-controls={listId} onClick={() => setOpen(!isOpen)} className="text-left underline decoration-dotted underline-offset-2 hover:decoration-solid">
        {line}
      </button>
      {isOpen && (
        <ul id={listId} className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">
          {frames.map((frame) => (
            <FrameLine key={frame.snapshotId} frame={frame} isApproved={isApproved(frame.snapshotId)} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </div>
  );
}

function FrameLine({ frame, isApproved, onOpen }: { frame: FrameView; isApproved: boolean; onOpen: (frameId: string) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(frame.snapshotId)} className="text-left text-slate-700 underline hover:text-slate-900">
        {frame.label} {frame.title}
      </button>
      {isApproved && <span className="text-slate-600"> · approved, stays approved</span>}
    </li>
  );
}

/** ⚠ *Words are cut off*, with what would make them show, and what an edit did to the texts around. */
export function FitHelp({ view, selected: { fit, cutElsewhere, warnings, change }, isLocked }: Pick<TextNoticesProps, 'view' | 'selected' | 'isLocked'>) {
  return (
    <div role="status" className="space-y-1 text-xs text-amber-800 empty:hidden">
      {(fit.isCut || fit.isWide) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span>
            <span aria-hidden>⚠ </span>{fit.isWide ? 'Its words are wider than its box.' : 'Words are cut off.'}{fit.fixes.length === 0 && ' Use fewer words, or a smaller size.'}
          </span>
          {fit.fixes.map((fix) => (
            <button key={fix.label} type="button" disabled={isLocked} onClick={() => change(fix.change)} className="rounded border border-amber-700 px-1.5 py-0.5 text-amber-900 hover:bg-amber-50 disabled:opacity-50">
              {fix.label}
            </button>
          ))}
        </div>
      )}
      {!fit.isCut && !fit.isWide && cutElsewhere.length > 0 && (
        <p>
          <span aria-hidden>⚠ </span>Words of it or of a copy are now cut off in {framesWord(cutElsewhere)} {frameRanges(view, cutElsewhere)}.
        </p>
      )}
      {warnings.map((warning) => (
        <p key={warning}>
          <span aria-hidden>⚠ </span>
          {warning}
        </p>
      ))}
    </div>
  );
}
