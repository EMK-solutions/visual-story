'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { draftReport, scenesToAdd, withoutRecordings, type DraftScene, type SceneDraft } from '@/lib/scene-draft';
import { readDraft, writeDraft } from '@/lib/scene-draft-store';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { browserStorage } from '@/lib/text-edits/edit-store';
import type { ScenesUpdate } from './scene-list';
import type { StoryVoiceState } from './use-story-voice';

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

export interface SceneDraftOptions {
  storyboardId: string;
  scenes: readonly StoryboardScene[];
  update: ScenesUpdate;
  voice: Pick<StoryVoiceState, 'view' | 'changeScenes'>;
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
export function useSceneDraft(options: SceneDraftOptions): SceneDraftState {
  const { draft, latest, store } = useStoredDraft(options.storyboardId);
  const [isMaking, setIsMaking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isUnderWay = useRef(false);
  const now = useRef(options);
  now.current = options;
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const change = useCallback(
    (update: (draft: SceneDraft) => SceneDraft): void => {
      if (isUnderWay.current) return;
      setMessage(null);
      store(update(latest.current));
    },
    [latest, store],
  );

  /** The voice first: a voice without its scene does nothing, a scene without its voice would be wrong. */
  const addScenes = useCallback(
    async (drafted: readonly DraftScene[]): Promise<string | null> => {
      const refuseFaults = (): void => {
        const [fault] = draftReport(drafted, now.current.scenes).faults;
        if (fault !== undefined) throw new Error(fault);
      };
      refuseFaults();
      const { scenes: existing, voice } = now.current;
      const taken = new Set([...existing.map(({ id }) => id), ...Object.keys(voice.view?.voice.scenes ?? {})]);
      const { scenes, changes } = scenesToAdd(drafted, taken);
      await voice.changeScenes(changes);
      if (!isMounted.current) return null;
      // The author may have added scenes meanwhile.
      refuseFaults();
      now.current.update((all) => [...all, ...scenes]);
      store(withoutRecordings(latest.current, drafted.flatMap(({ parts }) => parts.map(({ recordingId }) => recordingId))));
      now.current.onMade?.();
      return scenes[0].id;
    },
    [latest, store],
  );

  const make = useCallback(
    async (drafted: readonly DraftScene[]): Promise<string | null> => {
      if (isUnderWay.current || drafted.length === 0) return null;
      isUnderWay.current = true;
      setIsMaking(true);
      setMessage(null);
      try {
        return await addScenes(drafted);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'The scenes could not be made.');
        return null;
      } finally {
        isUnderWay.current = false;
        setIsMaking(false);
      }
    },
    [addScenes],
  );

  return { draft, change, isMaking, message, make };
}
