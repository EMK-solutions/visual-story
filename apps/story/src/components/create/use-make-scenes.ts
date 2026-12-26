'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { draftReport, scenesToAdd, type DraftScene } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { ScenesUpdate } from './scene-list';
import type { StoryVoiceState } from './use-story-voice';

export interface MakeScenesOptions {
  scenes: readonly StoryboardScene[];
  update: ScenesUpdate;
  voice: Pick<StoryVoiceState, 'view' | 'changeScenes'>;
  /** The scenes are in the script: their draft is over. */
  onMade: (drafted: readonly DraftScene[]) => void;
}

export interface MakeScenesState {
  /** Between the press and the scenes. The draft cannot be changed meanwhile. */
  isMaking: boolean;
  /** Why nothing was made. */
  message: string | null;
  /** Runs a change of the draft; nothing while scenes are made. */
  edit(act: () => void): void;
  /** Adds the scenes with their voice. The id of the first one; null when nothing was made. */
  make(drafted: readonly DraftScene[]): Promise<string | null>;
}

interface Workspace {
  now: RefObject<MakeScenesOptions>;
  isMounted: RefObject<boolean>;
}

/** The voice first: a voice without its scene does nothing, a scene without its voice would be wrong. A written script has none, so nothing is asked of the server. */
async function addScenes(drafted: readonly DraftScene[], { now, isMounted }: Workspace): Promise<string | null> {
  const refuseFaults = (): void => {
    const [fault] = draftReport(drafted, now.current.scenes).faults;
    if (fault !== undefined) throw new Error(fault);
  };
  refuseFaults();
  const { scenes: existing, voice } = now.current;
  const taken = new Set([...existing.map(({ id }) => id), ...Object.keys(voice.view?.voice.scenes ?? {})]);
  const { scenes, changes } = scenesToAdd(drafted, taken);
  if (Object.keys(changes).length > 0) await voice.changeScenes(changes);
  if (!isMounted.current) return null;
  // The author may have added scenes meanwhile.
  refuseFaults();
  now.current.update((all) => [...all, ...scenes]);
  now.current.onMade(drafted);
  return scenes[0].id;
}

/** Puts the scenes of a draft after those of the story. */
export function useMakeScenes(options: MakeScenesOptions): MakeScenesState {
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

  const edit = useCallback((act: () => void): void => {
    if (isUnderWay.current) return;
    setMessage(null);
    act();
  }, []);

  const make = useCallback(
    async (drafted: readonly DraftScene[]): Promise<string | null> => {
      if (isUnderWay.current || drafted.length === 0) return null;
      isUnderWay.current = true;
      setIsMaking(true);
      setMessage(null);
      try {
        return await addScenes(drafted, { now, isMounted });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'The scenes could not be made.');
        return null;
      } finally {
        isUnderWay.current = false;
        setIsMaking(false);
      }
    },
    [],
  );

  return { isMaking, message, edit, make };
}
