'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { voicedVersion, type VoicedVersion } from '@/lib/voiced-version';
import type { StoryVoiceState } from './use-story-voice';

/** What step 4 needs of the voice of the storyboard. */
export type ReviewVoice = Pick<StoryVoiceState, 'status' | 'settled'>;

export interface ShownVoice {
  /** The voice is not known yet: what plays the version opens once it is. */
  isWaiting: boolean;
  /** The version with its voice, the same object until one of them is another; null: it has none. */
  voiced: VoicedVersion | null;
  /** For the key of what plays the version: another voice has other times, so it opens anew. */
  playKey: string;
}

const NO_SCENES: readonly StoryboardScene[] = [];

/** The version shown with the voice its scenes have now. `scenes`: those of the script; `voice` absent or not read: no voice. */
export function useVoicedVersion(shown: { version: StoryboardVersion; project: Project } | null, scenes: readonly StoryboardScene[] = NO_SCENES, voice?: ReviewVoice): ShownVoice {
  const version = shown?.version ?? null;
  const project = shown?.project ?? null;
  const view = voice?.status === 'ready' ? voice.settled.view : null;
  const voiced = useMemo(() => (version === null || project === null || view === null ? null : voicedVersion(version, project, scenes, view)), [version, project, scenes, view]);
  // The words of a recording may come later than the recording, which is no new revision.
  const voiceKey = voiced === null || view === null ? 'no-voice' : `${voice?.settled.revision}/${Object.keys(view.transcripts).join('+')}`;
  return { isWaiting: voice?.status === 'loading', voiced, playKey: `${version?.id}/${voiceKey}` };
}
