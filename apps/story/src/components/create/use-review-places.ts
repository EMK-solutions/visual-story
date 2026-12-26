'use client';

import { useMemo, useRef } from 'react';
import type { ReviewPlace } from './review-view';

/** Where the author is in step 4. Lives in the workspace, so it survives a change of step; not stored. Nothing here draws the page anew. */
export interface ReviewPlaces {
  /** The frame and the tab last shown in a version. */
  placeOf(versionId: string): ReviewPlace | undefined;
  /** A version shows this now. What was asked for is there. */
  keep(versionId: string, place: ReviewPlace): void;
  /** The scene of the script that the next version opened has to show; null: none. */
  askedSceneId(): string | null;
  ask(sceneId: string | null): void;
}

/** `startId`: the scene asked for at first; null: none. */
export function useReviewPlaces(startId: string | null = null): ReviewPlaces {
  const places = useRef<ReadonlyMap<string, ReviewPlace>>(new Map());
  const asked = useRef(startId);
  return useMemo(
    () => ({
      placeOf: (versionId) => places.current.get(versionId),
      keep: (versionId, place) => {
        places.current = new Map([...places.current, [versionId, place]]);
        asked.current = null;
      },
      askedSceneId: () => asked.current,
      ask: (sceneId) => {
        asked.current = sceneId;
      },
    }),
    [],
  );
}
