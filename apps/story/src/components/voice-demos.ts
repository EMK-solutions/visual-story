import { compileScript, matchVoice, voiceTranscript, type Project } from '@visual-flow/story-core';
import script from '../../scripts/uc-voice-001.script.json';

/** The demo story on the time of a test transcript (`voice-clean-read`, `voice-pauses`). There is no sound. */
export function voiceDemo(setId: string): Project {
  const project = compileScript(script);
  const match = matchVoice(project, voiceTranscript(setId));
  if (!match) throw new Error(`No line of "${script.id}" was found in the data set "${setId}"`);
  return { ...project, voice: match.voice };
}
