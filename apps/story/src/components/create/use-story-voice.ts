'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { SceneVoiceChange } from '@/lib/story-voice';
import type { VoiceRunAsk, VoiceRunState } from '@/lib/voice-run';
import { useVoiceRun } from './use-voice-run';
import { useVoiceView, type LoadedVoice, type SettledVoice } from './use-voice-view';
import { changeSceneVoices } from './voice-api';

export { VOICE_POLL_MS } from './use-voice-run';
export type { SettledVoice } from './use-voice-view';

export interface StoryVoiceState extends LoadedVoice {
  /** Reads the voice again, and looks for a run that goes on. */
  reload(): void;
  /** For Review: stays the same while a run is under way. */
  settled: SettledVoice;
  /** A run of now, or one that this page saw end. */
  run: VoiceRunState | null;
  /** Between the press and the answer of the server. */
  isStarting: boolean;
  /** Why nothing was started, or what is wrong with asking for the run. */
  runMessage: string | null;
  generate(ask: VoiceRunAsk): Promise<void>;
  stop(): Promise<void>;
  /** Gives a copied scene the voice of its original; nothing when that has none. */
  copyScene(fromId: string, toId: string): void;
}

export interface StoryVoiceOptions {
  storyboardId: string;
  flush: () => Promise<void>;
  hasUnsaved: () => boolean;
}

/** The voice of the open storyboard and the run that makes it. One per storyboard: all variants share the voice. */
export function useStoryVoice({ storyboardId, flush, hasUnsaved }: StoryVoiceOptions): StoryVoiceState {
  const isUnderWay = useRef(false);
  const { loaded, settled, read, readAnew } = useVoiceView(storyboardId, isUnderWay);
  const { look, ...run } = useVoiceRun({ storyboardId, flush, hasUnsaved, isUnderWay, onVoice: read });
  const viewRef = useRef(loaded.view);
  viewRef.current = loaded.view;
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const reload = useCallback((): void => {
    readAnew();
    void look();
  }, [readAnew, look]);

  const copyScene = useCallback(
    (fromId: string, toId: string): void => {
      const scenes = viewRef.current?.voice.scenes ?? {};
      if (!Object.hasOwn(scenes, fromId)) return;
      const copy: SceneVoiceChange = { ...scenes[fromId] };
      changeSceneVoices(storyboardId, { [toId]: copy }).then(
        // Read, not taken from the answer: a read under way could bring the voice before the copy.
        () => (isMounted.current ? read() : undefined),
        // The copy has no voice then, and the scene list says so.
        () => undefined,
      );
    },
    [storyboardId, read],
  );

  return { ...loaded, reload, settled, ...run, copyScene };
}
