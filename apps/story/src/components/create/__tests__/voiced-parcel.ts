import { matchVoice, type Project, type SpokenWord, type Transcript } from '@visual-flow/story-core';
import { PARCEL_PROJECT, PARCEL_SEGMENTS } from './parcel-versions';

/** The parcel storyboard with a voice that says its script evenly. */

const WORD_SECONDS = 0.4;
const PAUSE_SECONDS = 1;

/** Lines said one after another: 0.4 s for each word, and 1 s after each line. */
export function transcriptOf(lines: readonly string[]): Transcript {
  let time = 0;
  const words = lines.flatMap((line) => {
    const said = line.split(/\s+/).map((text, index): SpokenWord => ({ text, startSeconds: time + index * WORD_SECONDS, endSeconds: time + (index + 1) * WORD_SECONDS }));
    time += said.length * WORD_SECONDS + PAUSE_SECONDS;
    return said;
  });
  return { words, durationSeconds: time };
}

export const PARCEL_TRANSCRIPT = transcriptOf(PARCEL_SEGMENTS);

/** A story on the time of its own lines, said evenly. */
export function voicedParcel(project: Project): Project {
  const lines = project.speech.segments.map(({ text }) => text).filter((text) => text !== '');
  const match = matchVoice(project, transcriptOf(lines));
  if (!match) throw new Error('No line of the parcel story was found in its own words');
  return { ...project, voice: match.voice };
}

export const VOICED_PARCEL: Project = voicedParcel(PARCEL_PROJECT as Project);
