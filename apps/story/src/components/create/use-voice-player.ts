'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { joinVoice, type JoinedVoice, type RecordingPart } from '@visual-flow/story-core';
import { fetchJoinedSound } from './voice-api';

/** The names of what the Voice panel and *Scenes from recordings* play, so that a scene and a recording never have the same one. */
export const playKey = {
  all: 'all',
  scene: (sceneId: string): string => `scene ${sceneId}`,
  recording: (recordingId: string): string => `recording ${recordingId}`,
  /** What a recording would give a scene. */
  proposed: (sceneId: string): string => `proposed ${sceneId}`,
  /** A scene that is not in the script yet. */
  drafted: (sceneId: string): string => `drafted ${sceneId}`,
  sentence: (sentenceId: string): string => `sentence ${sentenceId}`,
};

/** The parts of each scene, in the order they are played; a scene without parts is passed over. */
export type PlayedScenes = readonly (readonly RecordingPart[])[];

export interface VoicePlayer {
  /** The key of what is loading or playing. */
  target: string | null;
  isLoading: boolean;
  message: string | null;
  /** Give it to `<audio hidden data-testid="voice-sound">`. */
  audio: RefObject<HTMLAudioElement | null>;
  /** Plays these parts; stops them when what is loading or playing has the same key. */
  toggle(key: string, scenes: PlayedScenes): void;
  /** Stops the sound with this key; any other one goes on. The function stays the same. */
  stop(key: string): void;
  /** Stops a sound that has a part of this recording: the recording goes away. */
  stopRecording(recordingId: string): void;
}

const NOT_PLAYED = 'The voice could not be played.';

/** The parts in one sound; its words are not needed to hear it. */
export function joinedSound(scenes: PlayedScenes): JoinedVoice {
  const voiced = scenes.filter((parts) => parts.length > 0);
  return joinVoice(voiced.map((parts) => ({ parts: [...parts], silentSeconds: 0 })), {});
}

/** The one sound that is loading or playing. */
class Playback {
  private readonly request = new AbortController();
  private url: string | null = null;
  isOver = false;

  constructor(
    readonly key: string,
    private readonly scenes: PlayedScenes,
    private readonly element: HTMLAudioElement,
  ) {}

  has(recordingId: string): boolean {
    return this.scenes.some((parts) => parts.some((part) => part.recordingId === recordingId));
  }

  load(storyboardId: string): Promise<Blob> {
    return fetchJoinedSound(storyboardId, joinedSound(this.scenes), this.request.signal);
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

/** What is loading or playing now; `end` makes it silent. It ends on unmount. */
function usePlayback() {
  const [now, setNow] = useState<Pick<VoicePlayer, 'target' | 'isLoading' | 'message'>>({ target: null, isLoading: false, message: null });
  const playback = useRef<Playback | null>(null);

  useEffect(() => () => playback.current?.end(), []);

  const end = useCallback((message: string | null): void => {
    playback.current?.end();
    playback.current = null;
    setNow({ target: null, isLoading: false, message });
  }, []);

  return { now, setNow, playback, end };
}

/** Plays parts of recordings, never two sounds at once. It stops on unmount. */
export function useVoicePlayer(storyboardId: string): VoicePlayer {
  const audio = useRef<HTMLAudioElement>(null);
  const { now, setNow, playback, end } = usePlayback();

  const start = async (target: string, scenes: PlayedScenes, element: HTMLAudioElement): Promise<void> => {
    playback.current?.end();
    const mine = new Playback(target, scenes, element);
    playback.current = mine;
    setNow({ target, isLoading: true, message: null });
    let wav: Blob;
    try {
      wav = await mine.load(storyboardId);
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

  const stop = useCallback(
    (key: string): void => {
      if (playback.current?.key === key) end(null);
    },
    [playback, end],
  );

  const stopRecording = (recordingId: string): void => {
    if (playback.current?.has(recordingId)) end(null);
  };

  const toggle = (key: string, scenes: PlayedScenes): void => {
    if (now.target === key) end(null);
    else if (audio.current) void start(key, scenes, audio.current);
  };

  return { ...now, audio, toggle, stop, stopRecording };
}
