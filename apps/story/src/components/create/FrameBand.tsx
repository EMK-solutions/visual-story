'use client';

import { memo, useDeferredValue, useEffect, useRef, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import { sceneLabel } from './create-outcome';
import { FrameTile } from './FrameTile';
import { sceneSummary, type BoardStates, type SceneSummary } from './frame-states';
import type { ReviewLayout } from './review-view';
import type { SceneView, StoryboardView } from './storyboard-view';

export interface FrameBandProps {
  project: Project;
  view: StoryboardView;
  states: BoardStates;
  frameId: string | null;
  layout: ReviewLayout;
  onLayout: (layout: ReviewLayout) => void;
  onOpen: (frameId: string) => void;
}

const LAYOUTS: readonly { id: ReviewLayout; label: string }[] = [
  { id: 'one', label: 'One frame' },
  { id: 'all', label: 'All' },
];

const NO_STATE = { isApproved: false, notes: 0 };

/** Moves the list up or down just as far as the tile needs; `scrollIntoView` would also scroll the page. */
function keepInView(list: HTMLElement, tile: HTMLElement): void {
  const bottom = tile.offsetTop + tile.offsetHeight;
  if (tile.offsetTop < list.scrollTop) list.scrollTop = tile.offsetTop;
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
}

/** The folded scenes. All start unfolded; the scene of a new frame unfolds. */
function useFoldedScenes(view: StoryboardView, frameId: string | null) {
  const [fold, setFold] = useState<{ frameId: string | null; folded: ReadonlySet<string> }>({ frameId, folded: new Set() });
  if (fold.frameId !== frameId) {
    const shown = view.scenes.find((scene) => scene.frames.some((frame) => frame.snapshotId === frameId));
    setFold({ frameId, folded: new Set([...fold.folded].filter((id) => id !== shown?.sceneId)) });
  }
  const toggle = (sceneId: string) =>
    setFold((now) => ({ ...now, folded: now.folded.has(sceneId) ? new Set([...now.folded].filter((id) => id !== sceneId)) : new Set([...now.folded, sceneId]) }));
  return { folded: fold.folded, toggle };
}

/** '5 frames · 2 approved · 1 note'; zero parts left out. */
function summaryWords({ frames, approved, notes }: SceneSummary): string {
  const parts = [`${frames} ${frames === 1 ? 'frame' : 'frames'}`];
  if (approved > 0) parts.push(`${approved} approved`);
  if (notes > 0) parts.push(`${notes} ${notes === 1 ? 'note' : 'notes'}`);
  return parts.join(' · ');
}

function LayoutToggle({ layout, onLayout }: Pick<FrameBandProps, 'layout' | 'onLayout'>) {
  return (
    <div role="group" aria-label="View" className="inline-flex shrink-0 self-start overflow-hidden rounded-md border border-slate-300">
      {LAYOUTS.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={layout === id} onClick={() => onLayout(id)} className={`px-3 py-1 text-xs ${layout === id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

interface BandSceneProps extends Pick<FrameBandProps, 'states' | 'frameId' | 'onOpen'> {
  project: Project | null;
  scene: SceneView;
  isFolded: boolean;
  onFold: (sceneId: string) => void;
}

/** One scene of the band: its fold button and title, then its tiles or, folded, one line about them. */
function BandScene({ project, scene, states, frameId, isFolded, onFold, onOpen }: BandSceneProps) {
  const title = `${scene.number} ${scene.title}`;
  return (
    <section aria-label={sceneLabel(scene.number, scene.title)} className="space-y-2 pb-3">
      <div className="flex items-center gap-1 text-xs font-semibold text-slate-900">
        <button type="button" aria-expanded={!isFolded} aria-label={`${isFolded ? 'Unfold' : 'Fold'} scene ${scene.number}`} onClick={() => onFold(scene.sceneId)} className="shrink-0 rounded px-1 hover:bg-slate-100">
          <span aria-hidden>{isFolded ? '▸' : '▾'}</span>
        </button>
        <span title={title} className="min-w-0 truncate">
          {title}
        </span>
      </div>
      {isFolded ? (
        <p className="px-1 text-xs text-slate-500">{summaryWords(sceneSummary(scene, states))}</p>
      ) : (
        <ol className="space-y-2">
          {scene.frames.map((frame) => (
            <li key={frame.snapshotId}>
              <FrameTile project={project} frame={frame} state={states.frames.get(frame.snapshotId) ?? NO_STATE} isCurrent={frame.snapshotId === frameId} hasTitle={false} onOpen={onOpen} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The band at the left of step 4: one frame or all, and the scenes with their key frames. */
export const FrameBand = memo(function FrameBand({ project, view, states, frameId, layout, onLayout, onOpen }: FrameBandProps) {
  const list = useRef<HTMLDivElement>(null);
  const { folded, toggle } = useFoldedScenes(view, frameId);
  // The stills are drawn after the large frame.
  const stills = useDeferredValue<Project | null>(project, null);
  useEffect(() => {
    const tile = list.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list.current && tile) keepInView(list.current, tile);
  }, [frameId]);
  return (
    <nav aria-label="Frames" className="flex min-h-0 flex-col gap-2 max-lg:max-h-64">
      <LayoutToggle layout={layout} onLayout={onLayout} />
      <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto p-0.5">
        {view.scenes.map((scene) => (
          <BandScene key={scene.sceneId} project={stills} scene={scene} states={states} frameId={frameId} isFolded={folded.has(scene.sceneId)} onFold={toggle} onOpen={onOpen} />
        ))}
      </div>
    </nav>
  );
});
