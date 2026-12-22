'use client';

export interface ScriptChangedBarProps {
  /** False: only its room is kept, so that the picture keeps its size from scene to scene. */
  isShown: boolean;
  onShowChange: () => void;
  onCreateAgain: () => void;
}

/** Above the picture of a scene whose script changed after its key frames were made. */
export function ScriptChangedBar({ isShown, onShowChange, onCreateAgain }: ScriptChangedBarProps) {
  return (
    <div role="note" className={`flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[#b45309] bg-[#fffbeb] px-3 py-1 text-sm text-[#78350f] ${isShown ? '' : 'invisible'}`}>
      <p className="min-w-0 flex-1">The script of this scene changed after these key frames were made.</p>
      <button type="button" onClick={onShowChange} className="shrink-0 py-1 underline underline-offset-[3px] hover:text-slate-900">
        Show the change
      </button>
      <button type="button" onClick={onCreateAgain} className="shrink-0 rounded-md border border-[#b45309] bg-white px-3 py-1 hover:bg-amber-50">
        Create again
      </button>
    </div>
  );
}
