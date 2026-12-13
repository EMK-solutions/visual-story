'use client';

import { useMemo } from 'react';
import { matchVoice, storyLines, type Project, type VoiceMatch } from '@visual-flow/story-core';
import type { VoiceRecord } from '@/lib/voice-record';
import { storyChange, type StoryChange } from '@/lib/voice-change';
import type { SavedVoice } from './use-saved-voice';

export interface LabVoice {
  /** What the Play tab plays: the compiled story, with the voice when the recording fits it. */
  project: Project | null;
  match: VoiceMatch | null;
  /** The story was edited since the recording, so it plays on estimated time. */
  change: StoryChange | null;
  /** Nothing of the story was found in the recording. */
  isUnmatched: boolean;
}

function labVoice(project: Project | null, record: VoiceRecord | null): LabVoice {
  const without: LabVoice = { project, match: null, change: null, isUnmatched: false };
  if (!project || !record) return without;
  const change = storyChange(record.lines, storyLines(project).map((line) => line.text));
  if (change) return { ...without, change };
  const match = matchVoice(project, record.transcript);
  if (!match) return { ...without, isUnmatched: true };
  return { ...without, project: { ...project, voice: match.voice }, match };
}

/** The story of the lab with its recording. The voice is added for playing only: the compiled story stays as it is. */
export function useLabVoice(project: Project | null, saved: SavedVoice): LabVoice {
  const { record } = saved;
  return useMemo(() => labVoice(project, record), [project, record]);
}
