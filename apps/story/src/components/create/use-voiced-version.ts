'use client';

import { useMemo, useRef, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import type { VoiceView } from '@/lib/story-voice';
import { voicedVersion, type VoicedVersion } from '@/lib/voiced-version';
import type { PlayingReport } from './use-playing-report';
import type { StoryVoiceState } from './use-story-voice';
import { useTextFocus } from './use-text-focus';

/** What step 4 needs of the voice of the storyboard. */
export type ReviewVoice = Pick<StoryVoiceState, 'status' | 'view' | 'settled' | 'reload'>;

export interface ShownVoice {
  /** The voice is not known yet: what plays the version opens once it is. */
  isWaiting: boolean;
  /** The version with its voice, the same object until one of them is another; null: it has none. */
  voiced: VoicedVersion | null;
  /** For the key of what plays the version: another voice has other times, so it opens anew. */
  playKey: string;
}

const NO_SCENES: readonly StoryboardScene[] = [];

export interface HeldVoice extends ShownVoice {
  /** For what plays the version: another voice waits until it rests. The same function always. */
  onPlaying: PlayingReport;
}

/** A scene without a voice shows its words all the same: nobody can hear them. */
function withAllCaptions(version: StoryboardVersion, project: Project, scenes: readonly StoryboardScene[], view: VoiceView): VoicedVersion | null {
  const voiced = voicedVersion(version, project, scenes, view);
  if (!voiced?.project.voice) return voiced;
  return { ...voiced, project: { ...voiced.project, voice: { ...voiced.project.voice, captionsUnheard: true } } };
}

/**
 * Another voice of the same version waits while the author types and while the story plays: what plays the version opens
 * anew with it, paused, and that would take the field away, or lose the press of *Play* that ended the typing.
 */
function useHeldWhileBusy(next: ShownVoice, versionId: string | undefined): HeldVoice {
  const isTyping = useTextFocus();
  const [isPlaying, setIsPlaying] = useState(false);
  const held = useRef({ shown: next, versionId });
  const { shown } = held.current;
  const isHeld = (isTyping || isPlaying) && !shown.isWaiting && held.current.versionId === versionId && shown.playKey !== next.playKey;
  if (!isHeld) held.current = { shown: next, versionId };
  return { ...held.current.shown, onPlaying: setIsPlaying };
}

/** The version shown with the voice its scenes have now. `scenes`: those of the script; `voice` absent or never read: no voice. */
export function useVoicedVersion(shown: { version: StoryboardVersion; project: Project } | null, scenes: readonly StoryboardScene[] = NO_SCENES, voice?: ReviewVoice): HeldVoice {
  const version = shown?.version ?? null;
  const project = shown?.project ?? null;
  // The last voice that was read, also when a later read failed.
  const view = voice?.settled.view ?? null;
  const voiced = useMemo(() => (version === null || project === null || view === null ? null : withAllCaptions(version, project, scenes, view)), [version, project, scenes, view]);
  // The words of a recording may come later than the recording, which is no new revision.
  const voiceKey = voiced === null || view === null ? 'no-voice' : `${voice?.settled.revision}/${Object.keys(view.transcripts).join('+')}`;
  return useHeldWhileBusy({ isWaiting: voice?.status === 'loading' && view === null, voiced, playKey: `${version?.id}/${voiceKey}` }, version?.id);
}
