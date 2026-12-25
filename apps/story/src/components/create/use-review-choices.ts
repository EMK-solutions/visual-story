'use client';

import { useCallback, useState } from 'react';
import type { SceneScope } from '../scene-range';

/** How a storyboard plays, which has no animation yet: *Play as*. *With voice* is only there for a version that has one. */
export const PLAY_AS = [
  { id: 'voice', label: 'With voice', hint: 'Simulated moves between the frames, on the words of the voice' },
  { id: 'stills', label: 'Stills', hint: 'One frame after another, each for as long as its words take' },
  { id: 'speech', label: 'With speech timing', hint: 'Simulated moves between the frames, each held for as long as its words take' },
  { id: 'motion', label: 'Motion only', hint: 'Simulated moves between the frames, without waiting for the speech and without captions' },
] as const;

export type PlayAs = (typeof PLAY_AS)[number]['id'];

/** The choices of *Play as*. The moves of an animated draft are its own, not simulated ones. */
export function playAsOptions(hasVoice: boolean, isAnimated: boolean): readonly { id: PlayAs; label: string; hint: string }[] {
  const options = hasVoice ? PLAY_AS : PLAY_AS.filter(({ id }) => id !== 'voice');
  return isAnimated ? options.map((option) => ({ ...option, hint: option.hint.replace('Simulated moves', 'The moves') })) : options;
}

/** What the controls of step 4 are set to. *Motion only* is its own here: the player and an animated draft do not open with it because a storyboard played with it. */
export interface ReviewChoices {
  playAs: PlayAs;
  /** The author chose it; before that a voice is played, and without one *Play* turns to *Motion only*. */
  isPlayAsChosen: boolean;
  /** Off: *Play* goes one frame on. */
  isPlayAll: boolean;
  hasCaptions: boolean;
  scope: SceneScope;
}

const FIRST: ReviewChoices = { playAs: 'stills', isPlayAsChosen: false, isPlayAll: true, hasCaptions: true, scope: 'all' };

/** How this version plays: with its voice until the author chooses, and never with one it does not have. Without a voice an animated draft shows its moves until the author chooses. */
export function playAsOf({ playAs, isPlayAsChosen }: Pick<ReviewChoices, 'playAs' | 'isPlayAsChosen'>, hasVoice: boolean, isAnimated = false): PlayAs {
  if (hasVoice) return isPlayAsChosen ? playAs : 'voice';
  if (isAnimated && !isPlayAsChosen) return 'speech';
  return playAs === 'voice' ? 'speech' : playAs;
}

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
