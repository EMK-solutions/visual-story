'use client';

import { useCallback, useRef, useState } from 'react';
import { ticksOf, withoutSaved, withoutTicks, type DraftScene, type SceneDraft } from '@/lib/scene-draft';
import { readDraft, writeDraft } from '@/lib/scene-draft-store';
import { browserStorage } from '@/lib/text-edits/edit-store';
import { NOT_KEPT } from './draft-words';
import { useMakeScenes, type MakeScenesOptions } from './use-make-scenes';
import type { WhenSaved } from './use-when-saved';

export interface SceneDraftState {
  draft: SceneDraft;
  /** Nothing while scenes are made. */
  change(update: (draft: SceneDraft) => SceneDraft): void;
  /** Between the press and the scenes. The draft cannot be changed meanwhile. */
  isMaking: boolean;
  /** Why nothing was made. */
  message: string | null;
  /** Why the draft would be gone after a reload; null: it is kept, or the page does not promise it. */
  notKept: string | null;
  /** Adds the scenes with their voice. The id of the first one; null when nothing was made. */
  make(drafted: readonly DraftScene[]): Promise<string | null>;
}

export interface SceneDraftOptions extends Omit<MakeScenesOptions, 'onMade'> {
  storyboardId: string;
  /** The draft of the scenes stays until the script with them is saved. */
  whenSaved: WhenSaved;
  /** After the scenes were made. */
  onMade?: () => void;
}

/** The draft as it is kept in the browser. `latest` is right also before the next drawing. `storedTicks`: ticks that only the stored copy has, for a reload before the script is saved; those of the page count first. */
function useStoredDraft(storyboardId: string) {
  const [draft, setDraft] = useState(() => readDraft(browserStorage(), storyboardId));
  const [isKept, setIsKept] = useState(true);
  const latest = useRef(draft);
  const storedTicks = useRef<SceneDraft['ticks']>({});
  const store = useCallback(
    (next: SceneDraft): void => {
      latest.current = next;
      setDraft(next);
      setIsKept(writeDraft(browserStorage(), storyboardId, { ...next, ticks: { ...storedTicks.current, ...next.ticks } }));
    },
    [storyboardId],
  );
  return { draft, isKept, latest, storedTicks, store };
}

/** What the author does with recordings before they are scenes, and the step that makes the scenes. It lives with the workspace. */
export function useSceneDraft({ storyboardId, scenes, update, voice, whenSaved, onMade }: SceneDraftOptions): SceneDraftState {
  const { draft, isKept, latest, storedTicks, store } = useStoredDraft(storyboardId);
  const { isMaking, message, edit, make } = useMakeScenes({
    scenes,
    update,
    voice,
    onMade: (drafted) => {
      const used = drafted.flatMap(({ parts }) => parts.map(({ recordingId }) => recordingId));
      const made = withoutTicks(latest.current, used);
      storedTicks.current = { ...storedTicks.current, ...ticksOf(latest.current, used) };
      store(made);
      whenSaved(() => {
        // They wait for the same save, also those of scenes that were made after these.
        storedTicks.current = {};
        store(withoutSaved(latest.current, made, used));
      });
      onMade?.();
    },
  });
  const change = useCallback((next: (draft: SceneDraft) => SceneDraft): void => edit(() => store(next(latest.current))), [edit, latest, store]);
  return { draft, change, isMaking, message, notKept: isKept ? null : NOT_KEPT, make };
}
