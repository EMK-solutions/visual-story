'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { joinVoice, type JoinedVoice } from '@visual-flow/story-core';
import { partsInUse, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { fetchJoinedSound } from './voice-api';

/** All scenes, or one by its id. */
export type VoiceTarget = 'all' | string;

export interface VoicePlayer {
  /** Loading or playing. */
  target: VoiceTarget | null;
  isLoading: boolean;
  message: string | null;
  /** Give it to `<audio hidden data-testid="voice-sound">`. */
  audio: RefObject<HTMLAudioElement | null>;
  /** Plays this; stops it when it is loading or playing. */
  toggle(target: VoiceTarget): void;
}

const NOT_PLAYED = 'The voice could not be played.';

/** The voice of these scenes in one sound, in this order. A scene without a voice is passed over. */
export function joinedScenes(scenes: readonly StoryboardScene[], { voice, transcripts }: VoiceView): JoinedVoice {
  const parts = scenes.map(({ id }) => partsInUse(voice, id)).filter((own) => own.length > 0);
  return joinVoice(parts.map((own) => ({ parts: own, silentSeconds: 0 })), transcripts);
}

/** The one sound that is loading or playing. */
class Playback {
  private readonly request = new AbortController();
  private url: string | null = null;
  isOver = false;

  constructor(private readonly element: HTMLAudioElement) {}

  load(storyboardId: string, joined: JoinedVoice): Promise<Blob> {
    return fetchJoinedSound(storyboardId, joined, this.request.signal);
  }

  play(wav: Blob, onEnd: (message: string | null) => void): Promise<void> {
    this.url = URL.createObjectURL(wav);
    this.element.onended = () => onEnd(null);
    this.element.onerror = () => onEnd(NOT_PLAYED);
    this.element.src = this.url;
    return this.element.play();
  }

  /** Silent at once; an answer that still comes is dropped. */
  end(): void {
    if (this.isOver) return;
    this.isOver = true;
    this.request.abort();
    this.element.onended = null;
    this.element.onerror = null;
    this.element.pause();
    if (this.url === null) return;
    this.element.removeAttribute('src');
    URL.revokeObjectURL(this.url);
  }
}

/** Plays the voice of one scene or of all, never two sounds at once. It stops on unmount. */
export function useVoicePlayer(storyboardId: string, scenes: readonly StoryboardScene[], view: VoiceView): VoicePlayer {
  const [now, setNow] = useState<Pick<VoicePlayer, 'target' | 'isLoading' | 'message'>>({ target: null, isLoading: false, message: null });
  const audio = useRef<HTMLAudioElement>(null);
  const playback = useRef<Playback | null>(null);

  useEffect(() => () => playback.current?.end(), []);

  const end = useCallback((message: string | null): void => {
    playback.current?.end();
    playback.current = null;
    setNow({ target: null, isLoading: false, message });
  }, []);

  const start = async (target: VoiceTarget, element: HTMLAudioElement): Promise<void> => {
    playback.current?.end();
    const mine = new Playback(element);
    playback.current = mine;
    setNow({ target, isLoading: true, message: null });
    let wav: Blob;
    try {
      wav = await mine.load(storyboardId, joinedScenes(target === 'all' ? scenes : scenes.filter(({ id }) => id === target), view));
    } catch (error) {
      if (!mine.isOver) end(error instanceof Error ? error.message : NOT_PLAYED);
      return;
    }
    if (mine.isOver) return;
    try {
      await mine.play(wav, end);
      if (!mine.isOver) setNow({ target, isLoading: false, message: null });
    } catch {
      if (!mine.isOver) end(NOT_PLAYED);
    }
  };

  const toggle = (target: VoiceTarget): void => {
    if (now.target === target) end(null);
    else if (audio.current) void start(target, audio.current);
  };

  return { ...now, audio, toggle };
}
