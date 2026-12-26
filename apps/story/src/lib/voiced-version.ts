import { joinVoice, matchVoice, type JoinedVoice, type Project } from '@visual-flow/story-core';
import type { VoiceView } from '@/lib/story-voice';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { versionVoice } from '@/lib/version-voice';

export interface VoicedVersion {
  /** The project with `voice`: pictures, captions and named items follow the words. */
  project: Project;
  joined: JoinedVoice;
  /** Scenes of the version without a voice, by their number in it (from 1). */
  silentScenes: number[];
}

/**
 * A version with the voice its scenes have now, in its own order. Null when its scenes are not known, when none has a
 * voice, or when no word of the voice is in the version. Pure and client-safe.
 */
export function voicedVersion(version: StoryboardVersion, project: Project, scenes: readonly StoryboardScene[], view: VoiceView): VoicedVersion | null {
  const parts = versionVoice(version, project, scenes, view.voice);
  if (parts === null || parts.every((scene) => scene.parts.length === 0)) return null;
  const joined = joinVoice(parts, view.transcripts);
  const match = matchVoice(project, joined.transcript);
  if (match === null) return null;
  return {
    project: { ...project, voice: match.voice },
    joined,
    silentScenes: parts.flatMap((scene, index) => (scene.parts.length === 0 ? [index + 1] : [])),
  };
}
