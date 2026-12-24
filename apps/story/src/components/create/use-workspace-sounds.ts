'use client';

import { useRef } from 'react';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import type { ScenesUpdate } from './scene-list';
import { LEAVE_QUESTION, useRecordings, type RecordingsState } from './use-recordings';
import { useSceneDraft, type SceneDraftState } from './use-scene-draft';
import { useSceneProposal, type SceneProposalState } from './use-scene-proposal';
import { useSplitDraft, type SplitDraftState } from './use-split-draft';
import { useStoryVoice, type StoryVoiceState } from './use-story-voice';
import type { StoryboardState } from './use-storyboard';
import { useWhenSaved } from './use-when-saved';

export interface WorkspaceSounds {
  voice: StoryVoiceState;
  recordings: RecordingsState;
  sceneDraft: SceneDraftState;
  splitDraft: SplitDraftState;
  /** The run that asks a model for scenes. */
  proposal: SceneProposalState;
  /** Asks when a sound would be lost with the workspace. False: the author stays. */
  mayLeave: () => boolean;
}

/** The voice of the open storyboard, the author's recordings, and the drafts of scenes from them and from a pasted script. */
export function useWorkspaceSounds({ id, scenes, settings }: StoryboardDoc, { change, save, flush, hasUnsaved, isSaved }: StoryboardState): WorkspaceSounds {
  const whenSaved = useWhenSaved({ save, flush, isSaved });
  const voice = useStoryVoice({ storyboardId: id, flush, hasUnsaved });
  const recordings = useRecordings({ storyboardId: id, refresh: voice.refresh });
  const proposal = useSceneProposal({ settings, scenes });
  const making = { scenes, voice, whenSaved, update: (next: Parameters<ScenesUpdate>[0]) => change((edit) => ({ ...edit, scenes: next(edit.scenes) })) };
  const sceneDraft = useSceneDraft({ ...making, storyboardId: id, onMade: () => proposal.clear('recordings') });
  const splitDraft = useSplitDraft({ ...making, onOver: () => proposal.clear('script') });
  // Asked after a save, when the page may have been drawn again.
  const latest = useRef(recordings);
  latest.current = recordings;
  const mayLeave = (): boolean => !latest.current.hasUnsaved || window.confirm(LEAVE_QUESTION);
  return { voice, recordings, sceneDraft, splitDraft, proposal, mayLeave };
}
