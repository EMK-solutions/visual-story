'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SceneVoiceChange, SceneVoiceChanges } from '@/lib/story-voice';
import type { VoiceRunAsk, VoiceRunState } from '@/lib/voice-run';
import { useVoiceRun } from './use-voice-run';
import { useVoiceView, type LoadedVoice, type SettledVoice } from './use-voice-view';
import { changeSceneVoices, orderRecordings } from './voice-api';

export { VOICE_POLL_MS } from './use-voice-run';
export type { SettledVoice } from './use-voice-view';

export interface StoryVoiceState extends LoadedVoice {
  /** Reads the voice again, and looks for a run that goes on. */
  reload(): void;
  /** Reads the voice again without showing *Loading*. */
  refresh(): Promise<void>;
  /** Other parts for some scenes, then reads the voice, also after a refusal. Rejects with a sentence. */
  changeScenes(changes: SceneVoiceChanges): Promise<void>;
  /** The author's recordings in this order, then reads the voice, as `changeScenes`. */
  orderRecordings(order: readonly string[]): Promise<void>;
  /** For Review: stays the same while a run is under way. */
  settled: SettledVoice;
  /** A run of now, or one that this page saw end. */
  run: VoiceRunState | null;
  /** Between the press and the answer of the server. */
  isStarting: boolean;
  /** The voice has changed since it was read, or may have, and is being read again: nothing can be made from what is shown. */
  isOutdated: boolean;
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

/** Runs the reads after the first one, and says whether one is under way: the voice may have changed before it, so what the page shows until then is old. */
function useReadAfterChange() {
  const [isOutdated, setIsOutdated] = useState(false);
  const reads = useRef(0);
  const readChanged = useCallback(async (read: () => Promise<void>): Promise<void> => {
    const number = (reads.current += 1);
    setIsOutdated(true);
    await read();
    // Only the newest read brings the voice; `read` drops the answers of older ones.
    if (number === reads.current) setIsOutdated(false);
  }, []);
  return { isOutdated, readChanged };
}

/** The voice of the open storyboard and the run that makes it. One per storyboard: all variants share the voice. */
export function useStoryVoice({ storyboardId, flush, hasUnsaved }: StoryVoiceOptions): StoryVoiceState {
  const isUnderWay = useRef(false);
  const { loaded, settled, read, readAnew } = useVoiceView(storyboardId, isUnderWay);
  const { isOutdated, readChanged } = useReadAfterChange();
  const onVoice = useCallback((): Promise<void> => readChanged(read), [readChanged, read]);
  const { look, ...run } = useVoiceRun({ storyboardId, flush, hasUnsaved, isUnderWay, onVoice });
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
    void readChanged(readAnew);
    void look();
  }, [readChanged, readAnew, look]);

  const refresh = useCallback(async (): Promise<void> => {
    if (isMounted.current) await onVoice();
  }, [onVoice]);

  const readAfter = useCallback(
    async (change: Promise<unknown>): Promise<void> => {
      try {
        await change;
      } finally {
        // Read, not taken from the answer: a read under way could bring the voice before the change.
        await refresh();
      }
    },
    [refresh],
  );
  const changeScenes = useCallback((changes: SceneVoiceChanges) => readAfter(changeSceneVoices(storyboardId, changes)), [storyboardId, readAfter]);
  const reorder = useCallback((order: readonly string[]) => readAfter(orderRecordings(storyboardId, order)), [storyboardId, readAfter]);

  const copyScene = useCallback(
    (fromId: string, toId: string): void => {
      const scenes = viewRef.current?.voice.scenes ?? {};
      if (!Object.hasOwn(scenes, fromId)) return;
      const copy: SceneVoiceChange = { ...scenes[fromId] };
      // When it fails the copy has no voice, and the scene list says so.
      changeScenes({ [toId]: copy }).catch(() => undefined);
    },
    [changeScenes],
  );

  return { ...loaded, reload, refresh, changeScenes, orderRecordings: reorder, settled, ...run, isOutdated, copyScene };
}
