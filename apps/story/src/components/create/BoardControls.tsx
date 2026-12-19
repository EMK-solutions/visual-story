'use client';

import { ViewToggle, type BoardLayout } from './ViewToggle';

export interface BoardControlsProps {
  layout: BoardLayout;
  onLayout: (layout: BoardLayout) => void;
  isPlaying: boolean;
  onPlaying: (isPlaying: boolean) => void;
}

/** Rough play and the sheet or grid toggle, shown in the version bar of a storyboard. */
export function BoardControls({ layout, onLayout, isPlaying, onPlaying }: BoardControlsProps) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-pressed={isPlaying} onClick={() => onPlaying(!isPlaying)} className={`rounded-md border border-slate-300 px-3 py-1 text-xs ${isPlaying ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
        Rough play
      </button>
      <ViewToggle layout={layout} onChange={onLayout} />
    </div>
  );
}
