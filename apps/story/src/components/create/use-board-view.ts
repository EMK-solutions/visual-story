'use client';

import { useCallback, useState } from 'react';
import type { ReviewLayout, ReviewPlace, ReviewTab } from './review-view';
import type { ReviewPlayback } from './use-review-playback';

/** *One frame* or *All*, *Enlarge*, and the tab of the panel. */
export interface BoardView {
  layout: ReviewLayout;
  chooseLayout: (layout: ReviewLayout) => void;
  openFrame: (frameId: string) => void;
  isEnlarged: boolean;
  setEnlarged: (isEnlarged: boolean) => void;
  tab: ReviewTab;
  setTab: (tab: ReviewTab) => void;
}

/** A newly asked *Update* tab comes first; a closed one gives way to *Notes*; else the tab the version was left on. */
function firstTab(start: ReviewPlace | undefined, asks: number): ReviewTab {
  if (asks > 0 && asks !== start?.asks) return 'update';
  if (asks === 0 && start?.tab === 'update') return 'notes';
  return start?.tab ?? 'notes';
}

/** `asks`: what `UpdateTabs.asksOf` gives for the version now. */
export function useBoardView({ pick, frameId }: Pick<ReviewPlayback, 'pick' | 'frameId'>, start: ReviewPlace | undefined, asks: number): BoardView {
  const [layout, setLayout] = useState<ReviewLayout>('one');
  const [isEnlarged, setEnlarged] = useState(false);
  const [asked, setAsked] = useState(() => ({ asks, tab: firstTab(start, asks) }));
  if (asked.asks !== asks) {
    const closed: ReviewTab = asked.tab === 'update' ? 'notes' : asked.tab;
    setAsked({ asks, tab: asks > 0 ? 'update' : closed });
    if (asks > 0) setLayout('one');
  }
  const setTab = useCallback((tab: ReviewTab) => setAsked((now) => ({ ...now, tab })), []);
  const openFrame = useCallback(
    (id: string) => {
      pick(id);
      setLayout('one');
    },
    [pick],
  );
  const chooseLayout = useCallback(
    (next: ReviewLayout) => {
      // To *All*: the player rests first, so that nothing plays unseen.
      if (next === 'all' && frameId !== null) pick(frameId);
      setLayout(next);
    },
    [pick, frameId],
  );
  return { layout, chooseLayout, openFrame, isEnlarged, setEnlarged, tab: asked.tab, setTab };
}
