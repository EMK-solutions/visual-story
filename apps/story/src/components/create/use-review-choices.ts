'use client';

import { useCallback, useState } from 'react';
import type { SceneScope } from '../scene-range';

/** How a storyboard plays, which has no animation yet: *Play as*. */
export const PLAY_AS = [
  { id: 'stills', label: 'Stills', hint: 'One frame after another, each for as long as its words take' },
  { id: 'speech', label: 'With speech timing', hint: 'Simulated moves between the frames, each held for as long as its words take' },
  { id: 'motion', label: 'Motion only', hint: 'Simulated moves between the frames, without waiting for the speech and without captions' },
] as const;

export type PlayAs = (typeof PLAY_AS)[number]['id'];

/** What the controls of step 4 are set to. *Motion only* is its own here: the player and an animated draft do not open with it because a storyboard played with it. */
export interface ReviewChoices {
  playAs: PlayAs;
  /** The author chose it; before that *Play* turns to *Motion only*. */
  isPlayAsChosen: boolean;
  /** Off: *Play* goes one frame on. */
  isPlayAll: boolean;
  hasCaptions: boolean;
  scope: SceneScope;
}

const FIRST: ReviewChoices = { playAs: 'stills', isPlayAsChosen: false, isPlayAll: true, hasCaptions: true, scope: 'all' };

/** Kept outside the page of a version, which is new for each one: the choices last until the page is reloaded. */
let last = FIRST;

/** For tests: as after a reload. */
export function resetReviewChoices(): void {
  last = FIRST;
}

export function useReviewChoices(): [choices: ReviewChoices, choose: (change: Partial<ReviewChoices>) => void] {
  const [choices, setChoices] = useState(last);
  const choose = useCallback((change: Partial<ReviewChoices>) => {
    last = { ...last, ...change };
    setChoices(last);
  }, []);
  return [choices, choose];
}
