'use client';

import { memo, useDeferredValue, useEffect, useRef, useState, type RefObject } from 'react';
import type { Project } from '@visual-flow/story-core';
import { isPortrait } from '../stage-shape';
import { BandPlace } from './BandPlace';
import { BandScene, type BandSceneProps } from './BandScene';
import type { BoardStates } from './frame-states';
import type { BandEntry } from './review-scenes';
import type { ReviewLayout } from './review-view';
import type { StoryboardView } from './storyboard-view';

export interface FrameBandProps {
  project: Project;
  view: StoryboardView;
  /** The scenes of the version, and places for those of the script it does not have. */
  entries: readonly BandEntry[];
  states: BoardStates;
  frameId: string | null;
  /** The place that is open instead of a frame; null: none. */
  placeId: string | null;
  selectedSceneId: string | null;
  layout: ReviewLayout;
  /** Absent: one frame only, no switch to all. */
  onLayout?: (layout: ReviewLayout) => void;
  onOpen: (frameId: string) => void;
  onPlace: (sceneId: string) => void;
  /** Selects a scene, for a note on it. Absent: view only. */
  onScene?: (sceneId: string) => void;
  /** A run is under way: approvals are read-only. */
  isLocked?: boolean;
  /** Approves all frames of a scene, or takes their approvals back. Absent: view only, no menu. */
  onApproveScene?: BandSceneProps['onApproveScene'];
  /** *Make this scene again* for a scene, by its id in the script; undefined: not for this one. */
  makeAgain?: (scriptSceneId: string | null) => (() => void) | undefined;
}

const LAYOUTS: readonly { id: ReviewLayout; label: string }[] = [
  { id: 'one', label: 'One frame' },
  { id: 'all', label: 'All' },
];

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

/** Keeps the current tile in view, for a new frame or place and for a new size of the list. */
function useCurrentInView(list: RefObject<HTMLElement | null>, frameId: string | null, placeId: string | null) {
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
  }, [list, frameId, placeId]);
}

/** A tile pressed under *All* goes away with the grid, a button of an open place with the place; the focus then goes on to the current tile of the band. */
function useFocusAfterAll(list: RefObject<HTMLElement | null>, layout: ReviewLayout, placeId: string | null) {
  const before = useRef({ layout, placeId });
  useEffect(() => {
    const isBack = layout === 'one' && (before.current.layout === 'all' || (before.current.placeId !== null && placeId === null));
    before.current = { layout, placeId };
    // On *One frame* the focus stays on that button.
    if (isBack && document.activeElement === document.body) currentTile(list.current)?.focus({ preventScroll: true });
  }, [list, layout, placeId]);
}

interface Shown {
  frameId: string | null;
  layout: ReviewLayout;
  placeId: string | null;
}

/** Whether a frame came into sight between the two: a new one, or the same one after *All* or a place. */
const isFrameBack = (before: Shown, now: Shown): boolean =>
  before.frameId !== now.frameId || (before.layout !== now.layout && now.layout === 'one') || (before.placeId !== null && now.placeId === null);

/** The folded scenes. All start unfolded; the scene of a new frame unfolds, and that of the frame shown when *All* or a place closes. */
function useFoldedScenes(view: StoryboardView, now: Shown) {
  const { frameId, layout, placeId } = now;
  const [fold, setFold] = useState<Shown & { folded: ReadonlySet<string> }>({ ...now, folded: new Set() });
  if (fold.frameId !== frameId || fold.layout !== layout || fold.placeId !== placeId) {
    const isOpened = isFrameBack(fold, now);
    const shown = view.scenes.find((scene) => scene.frames.some((frame) => frame.snapshotId === frameId));
    setFold({ ...now, folded: isOpened ? new Set([...fold.folded].filter((id) => id !== shown?.sceneId)) : fold.folded });
  }
  const toggle = (sceneId: string) =>
    setFold((old) => ({ ...old, folded: old.folded.has(sceneId) ? new Set([...old.folded].filter((id) => id !== sceneId)) : new Set([...old.folded, sceneId]) }));
  return { folded: fold.folded, toggle };
}

function LayoutToggle({ layout, onLayout }: Required<Pick<FrameBandProps, 'layout' | 'onLayout'>>) {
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

/** Which scene's menu is open, one at a time. */
function useSceneMenu() {
  const [openSceneId, setOpenSceneId] = useState<string | null>(null);
  const toggle = (sceneId: string) => setOpenSceneId((now) => (now === sceneId ? null : sceneId));
  return { openSceneId, toggle };
}

/** The band at the left of step 4: one frame or all, and the scenes with their key frames. */
export const FrameBand = memo(function FrameBand(props: FrameBandProps) {
  const { project, view, entries, states, frameId, placeId, selectedSceneId, layout, onLayout, onOpen, onPlace, onScene, isLocked = false, onApproveScene, makeAgain } = props;
  const list = useRef<HTMLDivElement>(null);
  const { folded, toggle } = useFoldedScenes(view, { frameId, layout, placeId });
  // The stills are drawn after the large frame.
  const stills = useDeferredValue<Project | null>(project, null);
  const isVertical = isPortrait(project.frame);
  useCurrentInView(list, frameId, placeId);
  useFocusAfterAll(list, layout, placeId);
  const menu = useSceneMenu();
  return (
    <nav aria-label="Frames" className="flex min-h-0 min-w-0 gap-2 review-wide:flex-col">
      {onLayout && <LayoutToggle layout={layout} onLayout={onLayout} />}
      <div ref={list} className="relative flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto p-0.5 review-wide:block review-wide:space-y-3 review-wide:overflow-x-hidden review-wide:overflow-y-auto">
        {entries.map((entry) =>
          entry.kind === 'place' ? (
            <BandPlace key={entry.place.sceneId} place={entry.place} isCurrent={entry.place.sceneId === placeId} isPortrait={isVertical} onOpen={onPlace} />
          ) : (
            <BandScene
              key={entry.scene.sceneId}
              project={stills}
              view={view}
              scene={entry.scene}
              mark={entry.mark}
              states={states}
              frameId={placeId === null ? frameId : null}
              isFolded={folded.has(entry.scene.sceneId)}
              isSelected={entry.scene.sceneId === selectedSceneId}
              isMenuOpen={entry.scene.sceneId === menu.openSceneId}
              isLocked={isLocked}
              isPortrait={isVertical}
              onFold={toggle}
              onMenu={menu.toggle}
              onOpen={onOpen}
              onScene={onScene}
              onApproveScene={onApproveScene}
              onMakeAgain={makeAgain?.(entry.scriptSceneId)}
            />
          ),
        )}
      </div>
    </nav>
  );
});
