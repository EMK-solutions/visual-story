'use client';

import { memo, useDeferredValue, useEffect, useRef, useState, type RefObject } from 'react';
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
  selectedSceneId: string | null;
  layout: ReviewLayout;
  onLayout: (layout: ReviewLayout) => void;
  onOpen: (frameId: string) => void;
  /** Selects a scene, for a note on it. Absent: view only. */
  onScene?: (sceneId: string) => void;
}

const LAYOUTS: readonly { id: ReviewLayout; label: string }[] = [
  { id: 'one', label: 'One frame' },
  { id: 'all', label: 'All' },
];

const NO_STATE = { isApproved: false, notes: 0 };

const currentTile = (list: HTMLElement | null) => list?.querySelector<HTMLElement>('[aria-current="true"]');

/** The ring of the current tile, which is drawn outside its box. */
const RING_PX = 2;

/** Where a list scrolled to `from`, `room` long, goes to show the tile from `start` to `end`: just as far as needed. */
function scrolledTo(from: number, room: number, start: number, end: number): number {
  if (start - RING_PX < from) return start - RING_PX;
  return end + RING_PX > from + room ? end + RING_PX - room : from;
}

/** Shows the tile in the list, which runs down, or sideways when the page is stacked; `scrollIntoView` would also scroll the page. */
function keepInView(list: HTMLElement, tile: HTMLElement): void {
  list.scrollTop = scrolledTo(list.scrollTop, list.clientHeight, tile.offsetTop, tile.offsetTop + tile.offsetHeight);
  list.scrollLeft = scrolledTo(list.scrollLeft, list.clientWidth, tile.offsetLeft, tile.offsetLeft + tile.offsetWidth);
}

/** Keeps the current tile in view, for a new frame and for a new size of the list. */
function useCurrentInView(list: RefObject<HTMLElement | null>, frameId: string | null) {
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const show = () => {
      const tile = currentTile(element);
      if (tile) keepInView(element, tile);
    };
    show();
    const sizes = new ResizeObserver(show);
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [list, frameId]);
}

/** A tile pressed under *All* goes away with the grid; the focus then goes on to the current tile of the band. */
function useFocusAfterAll(list: RefObject<HTMLElement | null>, layout: ReviewLayout) {
  const before = useRef(layout);
  useEffect(() => {
    const isBack = before.current === 'all' && layout === 'one';
    before.current = layout;
    // On *One frame* the focus stays on that button.
    if (isBack && document.activeElement === document.body) currentTile(list.current)?.focus({ preventScroll: true });
  }, [list, layout]);
}

/** The folded scenes. All start unfolded; the scene of a new frame unfolds, and that of the frame shown when *All* closes. */
function useFoldedScenes(view: StoryboardView, frameId: string | null, layout: ReviewLayout) {
  const [fold, setFold] = useState<{ frameId: string | null; layout: ReviewLayout; folded: ReadonlySet<string> }>({ frameId, layout, folded: new Set() });
  if (fold.frameId !== frameId || fold.layout !== layout) {
    const isOpened = fold.frameId !== frameId || layout === 'one';
    const shown = view.scenes.find((scene) => scene.frames.some((frame) => frame.snapshotId === frameId));
    setFold({ frameId, layout, folded: isOpened ? new Set([...fold.folded].filter((id) => id !== shown?.sceneId)) : fold.folded });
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
    <div role="group" aria-label="View" className="inline-flex shrink-0 flex-col self-start overflow-hidden rounded-md border border-slate-300 review-wide:flex-row">
      {LAYOUTS.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={layout === id} onClick={() => onLayout(id)} className={`px-3 py-1 text-xs ${layout === id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

interface BandSceneProps extends Pick<FrameBandProps, 'states' | 'frameId' | 'onOpen' | 'onScene'> {
  project: Project | null;
  scene: SceneView;
  isFolded: boolean;
  isSelected: boolean;
  onFold: (sceneId: string) => void;
}

/** The title of a scene, which selects the scene for a note about no part; with the scene's own notes. */
function SceneTitle({ scene, notes, isSelected, onScene }: Pick<BandSceneProps, 'scene' | 'isSelected' | 'onScene'> & { notes: number }) {
  const title = `${scene.number} ${scene.title}`;
  if (!onScene) {
    return (
      <span title={title} className="min-w-0 truncate">
        {title}
      </span>
    );
  }
  return (
    <button
      type="button"
      title="Write a note on this scene"
      aria-pressed={isSelected}
      onClick={() => onScene(scene.sceneId)}
      className={`flex min-w-0 flex-1 items-center gap-1 rounded px-1 text-left ${isSelected ? 'bg-teal-400 text-slate-950 ring-2 ring-slate-900' : 'hover:bg-slate-100'}`}
    >
      <span className="min-w-0 truncate">{title}</span>
      {notes > 0 && (
        <>
          <span aria-hidden className="ml-auto shrink-0 font-normal">
            {notes} ✎
          </span>
          <span className="sr-only">, {notes === 1 ? '1 note' : `${notes} notes`}</span>
        </>
      )}
    </button>
  );
}

/** One scene of the band: its fold button and title, then its tiles or, folded, one line about them. */
function BandScene({ project, scene, states, frameId, isFolded, isSelected, onFold, onOpen, onScene }: BandSceneProps) {
  return (
    <section aria-label={sceneLabel(scene.number, scene.title)} className="w-min min-w-36 shrink-0 space-y-2 review-wide:w-auto review-wide:pb-3">
      <div className="flex items-center gap-1 text-xs font-semibold text-slate-900">
        <button type="button" aria-expanded={!isFolded} aria-label={`${isFolded ? 'Unfold' : 'Fold'} scene ${scene.number}`} onClick={() => onFold(scene.sceneId)} className="shrink-0 rounded px-1 hover:bg-slate-100">
          <span aria-hidden>{isFolded ? '▸' : '▾'}</span>
        </button>
        <SceneTitle scene={scene} notes={states.sceneNotes.get(scene.sceneId) ?? 0} isSelected={isSelected} onScene={onScene} />
      </div>
      {isFolded ? (
        <p className="px-1 text-xs text-slate-500">{summaryWords(sceneSummary(scene, states))}</p>
      ) : (
        <ol className="flex gap-2 review-wide:flex-col">
          {scene.frames.map((frame) => (
            <li key={frame.snapshotId} className="w-36 shrink-0 review-wide:w-auto">
              <FrameTile project={project} frame={frame} state={states.frames.get(frame.snapshotId) ?? NO_STATE} isCurrent={frame.snapshotId === frameId} hasTitle={false} onOpen={onOpen} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The band at the left of step 4: one frame or all, and the scenes with their key frames. */
export const FrameBand = memo(function FrameBand({ project, view, states, frameId, selectedSceneId, layout, onLayout, onOpen, onScene }: FrameBandProps) {
  const list = useRef<HTMLDivElement>(null);
  const { folded, toggle } = useFoldedScenes(view, frameId, layout);
  // The stills are drawn after the large frame.
  const stills = useDeferredValue<Project | null>(project, null);
  useCurrentInView(list, frameId);
  useFocusAfterAll(list, layout);
  return (
    <nav aria-label="Frames" className="flex min-h-0 min-w-0 gap-2 review-wide:flex-col">
      <LayoutToggle layout={layout} onLayout={onLayout} />
      <div ref={list} className="relative flex min-h-0 min-w-0 flex-1 gap-4 overflow-x-auto p-0.5 review-wide:block review-wide:overflow-x-hidden review-wide:overflow-y-auto">
        {view.scenes.map((scene) => (
          <BandScene key={scene.sceneId} project={stills} scene={scene} states={states} frameId={frameId} isFolded={folded.has(scene.sceneId)} isSelected={scene.sceneId === selectedSceneId} onFold={toggle} onOpen={onOpen} onScene={onScene} />
        ))}
      </div>
    </nav>
  );
});
