'use client';

import { useCallback, useMemo, useState } from 'react';
import type { BandEntry, ScenePlace } from './review-scenes';
import type { BoardView } from './use-board-view';
import type { ReviewPlayback } from './use-review-playback';

/** The place of a scene without key frames that is open in the middle of step 4. */
export interface ScenePlaceState {
  /** Null: none is open; one that is gone counts as closed. */
  place: ScenePlace | null;
  open: (sceneId: string) => void;
  close: () => void;
  /** The layout, whose ways to a frame and to *All* close the place. */
  layout: BoardView;
}

/** `asks`: what `UpdateTabs.asksOf` gives: a newly asked *Update* tab closes the place. `startId`: the scene whose place is open at first. */
export function useScenePlace(entries: readonly BandEntry[], view: BoardView, { pick, frameId }: Pick<ReviewPlayback, 'pick' | 'frameId'>, asks: number, startId?: string): ScenePlaceState {
  const [opened, setOpened] = useState<{ sceneId: string; asks: number } | null>(() => (startId === undefined ? null : { sceneId: startId, asks }));
  const placeId = opened !== null && opened.asks === asks ? opened.sceneId : null;
  const place = useMemo(() => entries.flatMap((entry) => (entry.kind === 'place' && entry.place.sceneId === placeId ? [entry.place] : []))[0] ?? null, [entries, placeId]);
  const { chooseLayout, openFrame } = view;
  const close = useCallback(() => setOpened(null), []);
  const open = useCallback(
    (sceneId: string) => {
      // The player rests first, so that nothing plays unseen.
      if (frameId !== null) pick(frameId);
      chooseLayout('one');
      setOpened({ sceneId, asks });
    },
    [pick, frameId, chooseLayout, asks],
  );
  const layout: BoardView = {
    ...view,
    openFrame: useCallback(
      (id) => {
        close();
        openFrame(id);
      },
      [close, openFrame],
    ),
    chooseLayout: useCallback(
      (next) => {
        if (next === 'all') close();
        chooseLayout(next);
      },
      [close, chooseLayout],
    ),
  };
  return { place, open, close, layout };
}
