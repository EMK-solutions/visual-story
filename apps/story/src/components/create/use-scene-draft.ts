'use client';

import { useCallback, useRef, useState } from 'react';
import { withoutRecordings, type DraftScene, type SceneDraft } from '@/lib/scene-draft';
import { readDraft, writeDraft } from '@/lib/scene-draft-store';
import { browserStorage } from '@/lib/text-edits/edit-store';
import { useMakeScenes, type MakeScenesOptions } from './use-make-scenes';

export interface SceneDraftState {
  draft: SceneDraft;
  /** Nothing while scenes are made. */
  change(update: (draft: SceneDraft) => SceneDraft): void;
  /** Between the press and the scenes. The draft cannot be changed meanwhile. */
  isMaking: boolean;
  /** Why nothing was made. */
  message: string | null;
  /** Adds the scenes with their voice. The id of the first one; null when nothing was made. */
  make(drafted: readonly DraftScene[]): Promise<string | null>;
}

export interface SceneDraftOptions extends Omit<MakeScenesOptions, 'onMade'> {
  storyboardId: string;
  /** After the scenes were made. */
  onMade?: () => void;
}

/** The draft as it is kept in the browser. `latest` is right also before the next drawing. */
function useStoredDraft(storyboardId: string) {
  const [draft, setDraft] = useState(() => readDraft(browserStorage(), storyboardId));
  const latest = useRef(draft);
  const store = useCallback(
    (next: SceneDraft): void => {
      latest.current = next;
      setDraft(next);
      writeDraft(browserStorage(), storyboardId, next);
    },
    [storyboardId],
  );
  return { draft, latest, store };
}

/** What the author does with recordings before they are scenes, and the step that makes the scenes. It lives with the workspace. */
export function useSceneDraft({ storyboardId, scenes, update, voice, onMade }: SceneDraftOptions): SceneDraftState {
  const { draft, latest, store } = useStoredDraft(storyboardId);
  const { isMaking, message, edit, make } = useMakeScenes({
    scenes,
    update,
    voice,
    onMade: (drafted) => {
      store(withoutRecordings(latest.current, drafted.flatMap(({ parts }) => parts.map(({ recordingId }) => recordingId))));
      onMade?.();
    },
  });
  const change = useCallback((next: (draft: SceneDraft) => SceneDraft): void => edit(() => store(next(latest.current))), [edit, latest, store]);
  return { draft, change, isMaking, message, make };
}
