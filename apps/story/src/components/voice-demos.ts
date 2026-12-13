import { compileScript, matchVoice, voiceTranscript, type Project } from '@visual-flow/story-core';
import mediaLibrary from '../../scripts/uc-voice-001.script.json';
import paymentsFirst from '../../scripts/uc-voice-003.script.json';

/** The story that each test transcript reads. */
const SCRIPTS = new Map<string, { id: string }>([
  ['voice-clean-read', mediaLibrary],
  ['voice-pauses', mediaLibrary],
  ['voice-quick-list', paymentsFirst],
]);

/** A demo story on the time of its test transcript. There is no sound. */
export function voiceDemo(setId: string): Project {
  const script = SCRIPTS.get(setId);
  if (!script) throw new Error(`No demo story for the data set "${setId}"`);
  const project = compileScript(script);
  const match = matchVoice(project, voiceTranscript(setId));
  if (!match) throw new Error(`No line of "${script.id}" was found in the data set "${setId}"`);
  return { ...project, voice: match.voice };
}
