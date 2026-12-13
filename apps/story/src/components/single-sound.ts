/** Pauses every sound and video under `root` that is playing, except the one that just started. */
export function pauseOtherSounds(root: ParentNode, playing: EventTarget | null): void {
  for (const media of root.querySelectorAll<HTMLMediaElement>('audio, video')) {
    if (media !== playing && !media.paused) media.pause();
  }
}
