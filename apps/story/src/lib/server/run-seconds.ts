import { joinVoice, segmentTimes } from '@visual-flow/story-core';
import { partsInUse, type VoiceView } from '@/lib/story-voice';
import type { VersionScene } from '@/lib/version-record';
import type { StoryboardRun } from './storyboard-run';
import { readVoiceView } from './story-voices';

/**
 * How long the voice of a storyboard really takes for each segment of a run (US-SN-105), for the text of the request.
 * Worked out scene by scene, because the parts of a scene are known. A segment that was not heard keeps its estimate.
 */

/** A scene of a run: which scene of the document it is, and its segments, from 1, both included. */
export type SpokenScene = Pick<VersionScene, 'sceneId' | 'first' | 'last'>;

/** A shorter time comes from a segment that was squeezed between others, not from one that was said. */
const LEAST_SECONDS = 0.05;

/**
 * The seconds of one scene's segments: how long each is spoken, the pause after it included, the last one to the end of
 * the scene's voice. Silence or words before the first script word of a scene and the 0.5 s between recordings belong to
 * no segment, so a picture can stand longer than its number says.
 */
function sceneSeconds(segments: readonly string[], sceneId: string | null, { voice, transcripts }: VoiceView): (number | null)[] {
  const parts = sceneId === null ? [] : partsInUse(voice, sceneId);
  const times = parts.length === 0 ? null : segmentTimes(segments, joinVoice([{ parts, silentSeconds: 0 }], transcripts).transcript);
  if (times === null) return segments.map(() => null);
  return times.map(({ startSeconds, endSeconds, status }) => {
    const seconds = endSeconds - startSeconds;
    return status !== 'missing' && seconds >= LEAST_SECONDS ? seconds : null;
  });
}

/** How long the voice takes for each segment; null: not measured. Undefined when none is. Pure. */
export function voiceSeconds(segments: readonly string[], scenes: readonly SpokenScene[], view: VoiceView): (number | null)[] | undefined {
  const measured = new Map(
    scenes.flatMap(({ sceneId, first, last }) => sceneSeconds(segments.slice(first - 1, last), sceneId, view).map((seconds, index) => [first - 1 + index, seconds] as const)),
  );
  const seconds = segments.map((_, index) => measured.get(index) ?? null);
  return seconds.some((one) => one !== null) ? seconds : undefined;
}

const scenesOfRun = ({ scenes, sceneIds }: StoryboardRun): SpokenScene[] =>
  sceneIds === undefined ? [] : scenes.map(({ first, last }, index) => ({ sceneId: sceneIds[index] ?? null, first, last }));

/**
 * The run with the seconds of the voice its scenes have now; the same object when nothing was measured.
 * `scenes`: omitted, those of the run by its `sceneIds`. Never rejects: a voice that cannot be read counts as none.
 */
export async function withVoiceSeconds(run: StoryboardRun, storyboardId: string, scenes: readonly SpokenScene[] = scenesOfRun(run)): Promise<StoryboardRun> {
  if (scenes.length === 0) return run;
  try {
    const view = await readVoiceView(storyboardId);
    const seconds = view === null ? undefined : voiceSeconds(run.segments, scenes, view);
    return seconds === undefined ? run : { ...run, seconds };
  } catch {
    // The times only guide the model: the estimates do without them, and the page Script says that the voice cannot be read.
    return run;
  }
}
