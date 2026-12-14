import { useEffect } from 'react';

/** Pauses every sound and video under `root` that is playing, except the one that just started. */
export function pauseOtherSounds(root: ParentNode, playing: EventTarget | null): void {
  for (const media of root.querySelectorAll<HTMLMediaElement>('audio, video')) {
    if (media !== playing && !media.paused) media.pause();
  }
}

/** On this page, the sound that starts last is the one that is heard. */
export function useSingleSound(): void {
  useEffect(() => {
    const onPlay = (event: Event) => pauseOtherSounds(document, event.target);
    document.addEventListener('play', onPlay, true);
    return () => document.removeEventListener('play', onPlay, true);
  }, []);
}
