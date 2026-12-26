'use client';

import { useEffect } from 'react';
import type { Project } from '@visual-flow/story-core';
import { isPanelKey } from '../../panel-keys';
import { Stage } from '../../Stage';
import { isPortrait, stageVars } from '../../stage-shape';

export interface Still {
  id: string;
  label: string;
  time: number;
}

/** The index after a step, staying inside the list. */
export const stepIndex = (index: number, step: number, count: number): number => Math.min(count - 1, Math.max(0, index + step));

interface Props {
  project: Project;
  stills: readonly Still[];
  index: number;
  onChange: (index: number | null) => void;
}

/** One still, as large as the window allows, over the page. Arrows go to the next and previous; Escape or a click outside closes it. */
export function StillLightbox({ project, stills, index, onChange }: Props) {
  const still = stills[index];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isPanelKey(event)) return;
      if (event.key === 'Escape') onChange(null);
      else if (event.key === 'ArrowRight') onChange(stepIndex(index, 1, stills.length));
      else if (event.key === 'ArrowLeft') onChange(stepIndex(index, -1, stills.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, stills.length, onChange]);
  if (!still) return null;
  const button = 'rounded-md bg-white/10 px-3 py-2 text-lg font-semibold text-white hover:bg-white/20 disabled:opacity-30';
  return (
    <div role="dialog" aria-modal="true" aria-label={still.label} data-testid="still-lightbox" style={stageVars(project.frame)} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-slate-950/90 p-6" onClick={() => onChange(null)}>
      {/* A vertical still is too narrow for its name and the buttons. */}
      <div className={`flex w-full max-w-[min(1600px,calc((100vh-9rem)*var(--stage-ratio)))] items-center justify-between text-white ${isPortrait(project.frame) ? 'min-w-[min(28rem,100%)]' : ''}`} onClick={(event) => event.stopPropagation()}>
        <p className="text-sm font-semibold">
          {still.label} <span className="font-normal text-slate-400">({index + 1} of {stills.length})</span>
        </p>
        <div className="flex gap-2">
          <button type="button" aria-label="Previous still" className={button} disabled={index === 0} onClick={() => onChange(stepIndex(index, -1, stills.length))}>←</button>
          <button type="button" aria-label="Next still" className={button} disabled={index === stills.length - 1} onClick={() => onChange(stepIndex(index, 1, stills.length))}>→</button>
          <button type="button" aria-label="Close" className={button} onClick={() => onChange(null)}>✕</button>
        </div>
      </div>
      <div className="w-full max-w-[min(1600px,calc((100vh-9rem)*var(--stage-ratio)))] overflow-hidden rounded-md [&_.stage-frame]:!w-full" onClick={(event) => event.stopPropagation()}>
        <Stage project={project} timeSeconds={still.time} wholeText />
      </div>
    </div>
  );
}
