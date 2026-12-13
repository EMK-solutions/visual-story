import type { ReactNode } from 'react';

interface ViewerControlsProps {
  timeSeconds: number;
  durationSeconds: number;
  isPlaying: boolean;
  isPlayAll: boolean;
  hasCaptions: boolean;
  /** The story cannot be shown yet: its maps are loading. */
  isWaiting: boolean;
  onPlayAllChange: (isPlayAll: boolean) => void;
  onBack: () => void;
  onPlayOrPause: () => void;
  onForward: () => void;
  onRestart: () => void;
  onSeek: (seconds: number) => void;
  onCaptionsChange: (hasCaptions: boolean) => void;
  /** More switches, at the end of the row. */
  children?: ReactNode;
}

/** The row of controls below the storyline strip. */
export function ViewerControls({
  timeSeconds,
  durationSeconds,
  isPlaying,
  isPlayAll,
  hasCaptions,
  isWaiting,
  onPlayAllChange,
  onBack,
  onPlayOrPause,
  onForward,
  onRestart,
  onSeek,
  onCaptionsChange,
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
      <button type="button" aria-label="Previous key snapshot" className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50" disabled={isWaiting} onClick={onBack}>
        ←
      </button>
      <button type="button" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50" disabled={isWaiting} onClick={onPlayOrPause}>
        {isPlaying ? 'Pause' : 'Play'}
      </button>
      <button type="button" aria-label="Next key snapshot" className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50" disabled={isWaiting} onClick={onForward}>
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
      <input
        aria-label="Time"
        type="range"
        min={0}
        max={durationSeconds}
        step={0.01}
        value={timeSeconds}
        disabled={isWaiting}
        onChange={(event) => onSeek(Number(event.target.value))}
        className="min-w-48 flex-1"
      />
      <span data-testid="time" className="tabular-nums text-sm">
        {timeSeconds.toFixed(1)}s / {durationSeconds.toFixed(1)}s
      </span>
      <label className="flex items-center gap-1.5 text-sm">
        <input type="checkbox" checked={hasCaptions} onChange={(event) => onCaptionsChange(event.target.checked)} />
        Captions
      </label>
      {children}
    </div>
  );
}
