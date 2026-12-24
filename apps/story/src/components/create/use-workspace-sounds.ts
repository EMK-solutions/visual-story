'use client';

import { useRef } from 'react';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { LEAVE_QUESTION, useRecordings, type RecordingsState } from './use-recordings';
import { useSceneDraft, type SceneDraftState } from './use-scene-draft';
import { useStoryVoice, type StoryVoiceState } from './use-story-voice';
import type { StoryboardState } from './use-storyboard';

export interface WorkspaceSounds {
  voice: StoryVoiceState;
  recordings: RecordingsState;
  sceneDraft: SceneDraftState;
  /** Asks when a sound would be lost with the workspace. False: the author stays. */
  mayLeave: () => boolean;
}

/** The voice of the open storyboard, the author's recordings, and the draft of scenes from them. */
export function useWorkspaceSounds({ id, scenes }: StoryboardDoc, { change, flush, hasUnsaved }: StoryboardState): WorkspaceSounds {
  const voice = useStoryVoice({ storyboardId: id, flush, hasUnsaved });
  const recordings = useRecordings({ storyboardId: id, refresh: voice.refresh });
  const sceneDraft = useSceneDraft({ storyboardId: id, scenes, update: (next) => change((edit) => ({ ...edit, scenes: next(edit.scenes) })), voice });
  // Asked after a save, when the page may have been drawn again.
  const latest = useRef(recordings);
  latest.current = recordings;
  const mayLeave = (): boolean => !latest.current.hasUnsaved || window.confirm(LEAVE_QUESTION);
  return { voice, recordings, sceneDraft, mayLeave };
}
