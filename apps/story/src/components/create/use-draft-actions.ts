'use client';

import { useMemo, useRef } from 'react';
import { withStart, withTitle, type DraftScene, type DraftSentence } from '@/lib/scene-draft';
import type { DraftFocus } from './use-draft-focus';
import type { SceneDraftState } from './use-scene-draft';
import { playKey, type VoicePlayer } from './use-voice-player';

/** What can be done with the scenes and sentences of the page. */
export interface DraftActions {
  playScene(sceneId: string): void;
  playSentence(sentence: DraftSentence): void;
  start(sentenceId: string): void;
  /** Puts a scene to the one before it. */
  join(sceneId: string): void;
  setTitle(sceneId: string, title: string): void;
}

export interface DraftActionsOptions {
  drafted: readonly DraftScene[];
  change: SceneDraftState['change'];
  player: VoicePlayer;
  focus: DraftFocus;
}

/** The same object at every drawing, so that a letter in a title does not draw the rows of 250 sentences again. */
export function useDraftActions(options: DraftActionsOptions): DraftActions {
  const now = useRef(options);
  now.current = options;
  return useMemo(
    () => ({
      playScene: (sceneId) => {
        const scene = now.current.drafted.find(({ id }) => id === sceneId);
        if (scene !== undefined) now.current.player.toggle(playKey.drafted(sceneId), [scene.parts]);
      },
      playSentence: ({ id, part }) => {
        if (part !== null) now.current.player.toggle(playKey.sentence(id), [[part]]);
      },
      start: (sentenceId) => {
        now.current.focus.toTitle(sentenceId);
        now.current.change((draft) => withStart(draft, sentenceId, true));
      },
      join: (sceneId) => {
        now.current.focus.toStart(sceneId);
        now.current.change((draft) => withStart(draft, sceneId, false));
      },
      setTitle: (sceneId, title) => now.current.change((draft) => withTitle(draft, sceneId, title)),
    }),
    [],
  );
}
