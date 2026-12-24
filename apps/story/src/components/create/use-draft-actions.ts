'use client';

import { useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { withStart, withText, withTitle, type DraftScene, type DraftSentence } from '@/lib/scene-draft';
import type { DraftFocus } from './use-draft-focus';
import type { SceneDraftState } from './use-scene-draft';
import type { TypedWordsState } from './use-typed-words';
import { playKey, type VoicePlayer } from './use-voice-player';

/** What can be done with the scenes and sentences of the page. */
export interface DraftActions {
  playScene(sceneId: string): void;
  playSentence(sentence: DraftSentence): void;
  start(sentenceId: string): void;
  /** Puts a scene to the one before it. */
  join(sceneId: string): void;
  setTitle(sceneId: string, title: string): void;
  /** Opens the words of a sentence in a field; the one that was open closes. */
  edit(sentenceId: string): void;
  /** What stands in the field after each letter. */
  type(sentence: DraftSentence, text: string): void;
  /** Closes the field with these words; `isLeft`: the focus is elsewhere already. */
  keepText(sentence: DraftSentence, text: string, isLeft: boolean): void;
  /** Closes the field, and the words stay as they were. */
  cancelEdit(sentenceId: string): void;
}

export interface DraftActionsOptions {
  drafted: readonly DraftScene[];
  change: SceneDraftState['change'];
  /** Left out: there is no sound. */
  player?: VoicePlayer;
  focus: DraftFocus;
  /** The sentence in the field. */
  setEditing: Dispatch<SetStateAction<string | null>>;
  onType: TypedWordsState['onType'];
}

/** The same object at every drawing, so that a letter in a title does not draw the rows of 250 sentences again. */
export function useDraftActions(options: DraftActionsOptions): DraftActions {
  const now = useRef(options);
  now.current = options;
  return useMemo(() => {
    const close = (sentenceId: string): void => {
      now.current.onType(null);
      now.current.setEditing((id) => (id === sentenceId ? null : id));
    };
    return {
      playScene: (sceneId) => {
        const scene = now.current.drafted.find(({ id }) => id === sceneId);
        if (scene !== undefined) now.current.player?.toggle(playKey.drafted(sceneId), [scene.parts]);
      },
      playSentence: ({ id, part }) => {
        if (part !== null) now.current.player?.toggle(playKey.sentence(id), [[part]]);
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
      edit: (sentenceId) => {
        // Why the last press made nothing goes away now, and not when the field is left: that would move the buttons.
        now.current.change((draft) => draft);
        now.current.setEditing(sentenceId);
      },
      type: (sentence, text) => now.current.onType({ sentence, text }),
      keepText: (sentence, text, isLeft) => {
        if (!isLeft) now.current.focus.toWords(sentence.id);
        now.current.change((draft) => withText(draft, sentence, text));
        close(sentence.id);
      },
      cancelEdit: (sentenceId) => {
        now.current.focus.toWords(sentenceId);
        close(sentenceId);
      },
    };
  }, []);
}
