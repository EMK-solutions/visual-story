import { useCallback, useRef, type RefObject } from 'react';

/** An audio player that can start from a given second: give `playerRef` to the `<audio>`. */
export function usePlayFrom(): { playerRef: RefObject<HTMLAudioElement | null>; playFrom: (seconds: number) => void } {
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const playFrom = useCallback((seconds: number) => {
    const player = playerRef.current;
    if (!player) return;
    player.currentTime = seconds;
    // A refused play (the browser blocks it, or a new click interrupts it) needs no message.
    player.play().catch(() => undefined);
  }, []);
  return { playerRef, playFrom };
}
