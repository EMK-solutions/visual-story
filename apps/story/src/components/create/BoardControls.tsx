'use client';

import { ViewToggle, type BoardLayout } from './ViewToggle';

/** The *Compare* toggle: on, off, or disabled when there is no other storyboard or update version. */
export interface CompareToggle {
  isOn: boolean;
  canCompare: boolean;
  onToggle: () => void;
}

export interface BoardControlsProps {
  layout: BoardLayout;
  onLayout: (layout: BoardLayout) => void;
  isPlaying: boolean;
  onPlaying: (isPlaying: boolean) => void;
  /** Null: no *Compare*. */
  compare: CompareToggle | null;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50';
const pressed = (isOn: boolean): string => (isOn ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50');

/** *Compare*, rough play and the sheet or grid toggle, shown in the version bar of a storyboard. While comparing only *Compare* shows. */
export function BoardControls({ layout, onLayout, isPlaying, onPlaying, compare }: BoardControlsProps) {
  const isComparing = compare?.isOn === true;
  return (
    <div className="flex items-center gap-2">
      {compare && (
        <button type="button" aria-pressed={compare.isOn} disabled={!compare.canCompare} onClick={compare.onToggle} className={`${BUTTON} ${pressed(compare.isOn)}`}>
          Compare
        </button>
      )}
      {!isComparing && (
        <>
          <button type="button" aria-pressed={isPlaying} onClick={() => onPlaying(!isPlaying)} className={`${BUTTON} ${pressed(isPlaying)}`}>
            Rough play
          </button>
          <ViewToggle layout={layout} onChange={onLayout} />
        </>
      )}
    </div>
  );
}
