'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Playhead } from './use-playhead';

interface ClockState {
  timeSeconds: number;
  playing: boolean;
}

/** Sent to an element that refused to play, which it has no event of its own for. */
export const PLAY_REFUSED = 'playrefused';

/** How far an element's time may differ from the time it was given. */
const ROUNDING_SECONDS = 0.01;

/**
 * Plays a media element and says what time it is. Play, pause and seeking take
 * effect in the element at once, so one click can seek and play. The element's
 * events come later: they are read as "look again", never as what happened,
 * because the element may have been started or stopped again in between.
 */
class MediaClock {
  private media: HTMLMediaElement | null = null;
  private playing = false;
  /** Where `playTo` stops. */
  private stopAt: number | null = null;

  constructor(
    /** While paused this is the time asked for, not what the element rounded it to. */
    private timeSeconds: number,
    private durationSeconds: number,
    private readonly show: (state: ClockState) => void,
  ) {}

  setDuration(seconds: number): void {
    this.durationSeconds = seconds;
  }

  /** Takes over an element; the answer lets go of it and leaves it paused. */
  attach(media: HTMLMediaElement | null): (() => void) | undefined {
    this.media = media;
    if (!media) return undefined;
    media.currentTime = this.timeSeconds;
    const events = [['timeupdate', this.read], ['play', this.follow], ['pause', this.follow], ['ended', this.follow]] as const;
    for (const [name, listener] of events) media.addEventListener(name, listener);
    return () => {
      for (const [name, listener] of events) media.removeEventListener(name, listener);
      this.media = null;
      media.pause();
      this.rest(this.timeSeconds);
    };
  }

  readonly setPlaying = (value: boolean | ((current: boolean) => boolean)): void => {
    if (typeof value === 'function' ? value(this.playing) : value) this.start(null);
    else this.pause();
  };

  readonly playTo = (seconds: number): void => this.start(seconds);

  readonly seek = (seconds: number): void => {
    this.stopAt = null;
    this.timeSeconds = seconds;
    if (this.media) this.media.currentTime = seconds;
    this.publish();
  };

  /** Takes the element's time while it plays, and stops where it should. */
  readonly read = (): void => {
    const { media } = this;
    if (!media || !this.playing) return;
    const limit = this.limit();
    if (media.ended) this.stop(this.durationSeconds);
    else if (media.currentTime >= limit) this.stop(limit);
    else {
      const isBehind = media.currentTime < this.timeSeconds && this.timeSeconds - media.currentTime <= ROUNDING_SECONDS;
      if (!isBehind) this.timeSeconds = media.currentTime;
      this.publish();
    }
  };

  /** The element started, paused or ended, by us or from outside (media keys). */
  private readonly follow = (): void => {
    const { media } = this;
    if (!media) return;
    // Moving a paused element to its end may give `ended` too: only a playing one stops.
    if (media.paused || media.ended) this.pause();
    else if (!this.playing) {
      this.stopAt = null;
      this.playing = true;
      this.read();
    }
  };

  private limit(): number {
    return Math.min(this.stopAt ?? this.durationSeconds, this.durationSeconds);
  }

  private start(stopAt: number | null): void {
    const { media } = this;
    if (!media) return;
    this.stopAt = stopAt;
    if (this.playing) return;
    if (this.timeSeconds >= this.limit()) return;
    // An element that is asked to play at its end starts again from 0.
    if (this.timeSeconds >= media.duration) {
      this.stop(this.durationSeconds);
      return;
    }
    if (Math.abs(media.currentTime - this.timeSeconds) > ROUNDING_SECONDS) media.currentTime = this.timeSeconds;
    this.playing = true;
    this.publish();
    media.play().catch((error: unknown) => {
      if (this.media !== media) return;
      // A pause right after play ends the request with this error; the story may be playing again by now.
      const isInterrupted = error instanceof DOMException && error.name === 'AbortError';
      if (!isInterrupted || media.paused) this.pause();
      if (!isInterrupted) media.dispatchEvent(new Event(PLAY_REFUSED));
    });
  }

  private pause(): void {
    if (!this.playing) return;
    this.read();
    if (!this.playing) return;
    this.media?.pause();
    this.rest(this.timeSeconds);
  }

  /** Pauses at exactly this time. */
  private stop(seconds: number): void {
    if (this.media) {
      this.media.pause();
      this.media.currentTime = seconds;
    }
    this.rest(seconds);
  }

  private rest(seconds: number): void {
    this.stopAt = null;
    this.playing = false;
    this.timeSeconds = seconds;
    this.publish();
  }

  private publish(): void {
    this.show({ timeSeconds: this.timeSeconds, playing: this.playing });
  }
}

const keepIfSame = (next: ClockState) => (current: ClockState): ClockState =>
  current.timeSeconds === next.timeSeconds && current.playing === next.playing ? current : next;

/**
 * The same clock as `usePlayhead`, but a media element tells the time, so the
 * pictures stay with the sound. Without an element it can be moved, not played.
 */
export function useMediaPlayhead(media: HTMLMediaElement | null, durationSeconds: number, startSeconds = 0): Playhead {
  const [state, setState] = useState<ClockState>({ timeSeconds: startSeconds, playing: false });
  const [clock] = useState(() => new MediaClock(startSeconds, durationSeconds, (next) => setState(keepIfSame(next))));

  useEffect(() => clock.setDuration(durationSeconds), [clock, durationSeconds]);
  useEffect(() => clock.attach(media), [clock, media]);

  useEffect(() => {
    if (!state.playing) return undefined;
    let handle = 0;
    const tick = () => {
      clock.read();
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [clock, state.playing]);

  return useMemo(
    () => ({ ...state, setTimeSeconds: clock.seek, setPlaying: clock.setPlaying, playTo: clock.playTo }),
    [clock, state],
  );
}
