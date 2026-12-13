'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useMediaPlayhead } from './use-media-playhead';
import { usePlayhead, type Playhead } from './use-playhead';

/**
 * The clock of a story: its sound when there is one, else the time that passes.
 * The clock that does not answer is paused and moves along, so the other can take over at the same time.
 */
export function useStoryClock(media: HTMLMediaElement | null, durationSeconds: number, startSeconds: number): Playhead {
  const frames = usePlayhead(durationSeconds, startSeconds);
  const sound = useMediaPlayhead(media, durationSeconds, startSeconds);
  const hasSound = media !== null;
  const [now, idle] = hasSound ? [sound, frames] : [frames, sound];

  const { setTimeSeconds: seekFrames, setPlaying: playFrames } = frames;
  const { setTimeSeconds: seekSound } = sound;
  const setTimeSeconds = useCallback(
    (seconds: number) => {
      seekFrames(seconds);
      seekSound(seconds);
    },
    [seekFrames, seekSound],
  );

  const answeredRef = useRef(hasSound);
  useEffect(() => {
    if (answeredRef.current === hasSound) return;
    answeredRef.current = hasSound;
    playFrames(false);
    // The one that answered until now is the idle one.
    setTimeSeconds(idle.timeSeconds);
  }, [hasSound, idle.timeSeconds, playFrames, setTimeSeconds]);

  return { ...now, setTimeSeconds };
}
