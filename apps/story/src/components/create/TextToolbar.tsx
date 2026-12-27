'use client';

import { useRef } from 'react';
import type { FramePart, Project, WordField } from '@visual-flow/story-core';
import { barPlace } from './popup-place';
import { TextControls } from './TextControls';
import { FitHelp, ReachWarning, type TextNoticesProps } from './TextNotices';
import { TextScope } from './TextScope';
import { usePopupPlace } from './use-popup-place';

export interface TextToolsProps extends TextNoticesProps {
  project: Project;
  onEditWords: (field: WordField) => void;
}

/** The words, size, style and colour of the selected text, and what an edit reaches. */
export function TextTools({ project, onEditWords, ...notices }: TextToolsProps) {
  const { selected, isLocked } = notices;
  return (
    <div role="group" aria-label="Text tools" className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {selected.places.map(({ field }) => (
          <button key={field} type="button" disabled={isLocked} onClick={() => onEditWords(field)} title="Or double-click it on the picture" className="h-7 rounded border border-slate-300 px-2 text-xs text-slate-800 hover:bg-slate-50 disabled:opacity-50">
            {selected.places.length === 1 ? 'Edit words' : field === 'value' ? 'Edit number' : 'Edit label'}
          </button>
        ))}
        <TextControls project={project} selected={selected} isLocked={isLocked} />
      </div>
      <TextScope scope={selected.scope} />
      <ReachWarning {...notices} />
      <FitHelp {...notices} />
    </div>
  );
}

/** The bar beside the selected text of the frame; `box`: the text, in shares of what the animation shows in. */
export function TextToolbar({ box, ...tools }: TextToolsProps & { box: FramePart['box'] }) {
  const root = useRef<HTMLDivElement>(null);
  const placed = usePopupPlace(root, box, barPlace);
  return (
    <div ref={root} style={placed} className="absolute z-20 w-max max-w-[min(40rem,100%)] overflow-y-auto rounded-md border border-slate-300 bg-white p-2 shadow-lg">
      <TextTools {...tools} />
    </div>
  );
}
