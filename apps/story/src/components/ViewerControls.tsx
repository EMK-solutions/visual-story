import type { ReactNode, Ref } from 'react';
import { SPACE_PLAYS } from './space-plays';

/** What the buttons that go to another picture are called. */
const SNAPSHOT_STEPS = { back: 'Previous key snapshot', on: 'Next key snapshot' } as const;

export interface ViewerControlsProps {
  timeSeconds: number;
  durationSeconds: number;
  isPlaying: boolean;
  isPlayAll: boolean;
  hasCaptions: boolean;
  /** Captions are not drawn now: their checkbox keeps its value and cannot be changed. */
  isCaptionsDisabled?: boolean;
  /** The story cannot be shown yet: its maps are loading. */
  isWaiting: boolean;
  onPlayAllChange: (isPlayAll: boolean) => void;
  onBack: () => void;
  onPlayOrPause: () => void;
  onForward: () => void;
  onRestart: () => void;
  onCaptionsChange: (hasCaptions: boolean) => void;
  stepNames?: { back: string; on: string };
  /** The *Play* button, for the focus. */
  playButton?: Ref<HTMLButtonElement>;
  /** More switches, at the end of the row. */
  children?: ReactNode;
}

/** The row of controls below the storyline strip and its time slider. */
export function ViewerControls({
  timeSeconds,
  durationSeconds,
  isPlaying,
  isPlayAll,
  hasCaptions,
  isCaptionsDisabled = false,
  isWaiting,
  onPlayAllChange,
  onBack,
  onPlayOrPause,
  onForward,
  onRestart,
  onCaptionsChange,
  stepNames = SNAPSHOT_STEPS,
  playButton,
  children,
}: ViewerControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label
        className="flex cursor-pointer select-none items-center gap-2 rounded-md bg-white px-3 py-1.5 text-sm"
        title="On: play the whole story. Off: play one step, to the next key snapshot."
      >
        <input
          type="checkbox"
          role="switch"
          checked={isPlayAll}
          onChange={(event) => onPlayAllChange(event.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="relative h-4 w-7 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-3 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-slate-900 peer-checked:after:translate-x-3 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-500 peer-focus-visible:ring-offset-1"
        />
        Play all
      </label>
      <button type="button" {...SPACE_PLAYS} aria-label={stepNames.back} className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50" disabled={isWaiting} onClick={onBack}>
        ←
      </button>
      <button ref={playButton} type="button" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50" disabled={isWaiting} onClick={onPlayOrPause}>
        {isPlaying ? 'Pause' : 'Play'}
      </button>
      <button type="button" {...SPACE_PLAYS} aria-label={stepNames.on} className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50" disabled={isWaiting} onClick={onForward}>
        →
      </button>
      <button
        type="button"
        className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50"
        disabled={isWaiting}
        onClick={onRestart}
      >
        Restart
      </button>
      <span data-testid="time" className="tabular-nums text-sm">
        {timeSeconds.toFixed(1)}s / {durationSeconds.toFixed(1)}s
      </span>
      <label className={`flex items-center gap-1.5 text-sm ${isCaptionsDisabled ? 'text-slate-400' : ''}`}>
        <input type="checkbox" checked={hasCaptions} disabled={isCaptionsDisabled} onChange={(event) => onCaptionsChange(event.target.checked)} />
        Captions
      </label>
      {children}
    </div>
  );
}
