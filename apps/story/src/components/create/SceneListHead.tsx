'use client';

import { ScopeMark } from './ScopeMark';

export interface SceneListHeadProps {
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
}

/** The title of the scene list, and the button that collapses and opens it. */
export function SceneListHead({ isOpen, onOpen }: SceneListHeadProps) {
  const label = isOpen ? 'Hide the scene list' : 'Show the scene list';
  return (
    <div className="flex min-h-[34px] shrink-0 items-center justify-between px-1">
      {isOpen ? <h2 className="text-base font-bold text-slate-900">Scenes</h2> : null}
      {isOpen ? <ScopeMark of="all" /> : null}
      {/* One button for both, so the focus stays on it. */}
      <button key="flip" type="button" aria-label={label} title={label} onClick={() => onOpen(!isOpen)} className="min-h-[34px] min-w-[34px] rounded-md text-slate-700 hover:bg-white">
        <span aria-hidden>{isOpen ? '«' : '»'}</span>
      </button>
    </div>
  );
}
