'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Stage } from '../Stage';
import { isPortrait } from '../stage-shape';
import type { FrameMarkState, FrameSource, KeyFrame } from '@/lib/key-frame-types';
import { useSourceProject } from './use-source-project';

const DOT_CLASS: Record<FrameMarkState, string> = {
  best: 'bg-emerald-600',
  good: 'bg-sky-500',
  fix: 'bg-amber-500',
  bad: 'bg-rose-600',
  changed: 'bg-white ring-2 ring-slate-400',
  unmarked: '',
};

interface Props {
  frame: KeyFrame;
  source: FrameSource | undefined;
  state: FrameMarkState;
  selected: boolean;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  children?: ReactNode;
}

/** True once the element has been within 600 px of the viewport. Without IntersectionObserver (old browsers, tests) it is true at once. */
function useNearViewport(): [React.RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const node = ref.current;
    if (near || !node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);
  return [ref, near];
}

/** One key frame: its still (drawn once it is near the screen), a caption, a mark dot, and the mark bar when selected. */
export function FrameCard({ frame, source, state, selected, onSelect, onOpen, children }: Props) {
  const [ref, near] = useNearViewport();
  const loaded = useSourceProject(near ? frame.sourceKey : null);
  const label = `${source?.label ?? frame.sourceKey} · ${frame.title}`;
  // Every card keeps one box, so that the rows of many stories stay even.
  const isVertical = 'project' in loaded && isPortrait(loaded.project.frame);
  return (
    <div
      ref={ref}
      data-testid="frame-card"
      data-frame-id={frame.id}
      aria-selected={selected}
      className={`relative flex min-w-0 cursor-pointer flex-col gap-1 rounded-md bg-white p-1 ${selected ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}
      onClick={() => onSelect(frame.id)}
      onDoubleClick={() => onOpen(frame.id)}
    >
      <div className={`storyboard-still aspect-video overflow-hidden rounded bg-slate-200 ${isVertical ? 'still-fit' : '[&_.stage-frame]:!w-full'}`}>
        {'project' in loaded ? <Stage project={loaded.project} timeSeconds={frame.timeSeconds} wholeText /> : null}
        {'failed' in loaded ? <p className="p-2 text-xs text-red-700">Story failed to load</p> : null}
      </div>
      {state === 'unmarked' ? null : <span data-testid="mark-dot" data-state={state} title={state} className={`absolute right-2 top-2 h-3 w-3 rounded-full ${DOT_CLASS[state]}`} />}
      <p className="truncate px-1 text-xs text-slate-700" title={label}>
        {label}
      </p>
      {children}
    </div>
  );
}
