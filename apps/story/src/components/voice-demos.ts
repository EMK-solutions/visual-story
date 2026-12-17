import { compileScript, matchVoice, voiceTranscript, type Project } from '@visual-flow/story-core';
import mediaLibrary from '../../scripts/uc-voice-001.script.json';
import paymentsFirst from '../../scripts/uc-voice-003.script.json';
import madeTheDifference from '../../scripts/uc-voice-005.script.json';
import oneByOne from '../../scripts/uc-voice-006.script.json';
import oneOrder from '../../scripts/uc-voice-007.script.json';

/** The stories that each test transcript reads. */
const SCRIPTS = new Map<string, readonly { id: string }[]>([
  ['voice-clean-read', [mediaLibrary]],
  ['voice-pauses', [mediaLibrary]],
  ['voice-quick-list', [paymentsFirst]],
  ['voice-still-picture', [madeTheDifference, oneByOne]],
  ['voice-across-scenes', [oneOrder]],
]);

/** A demo story on the time of its test transcript: the first one that reads it, or the one with `scriptId`. There is no sound. */
export function voiceDemo(setId: string, scriptId?: string): Project {
  const scripts = SCRIPTS.get(setId);
  if (!scripts) throw new Error(`No demo story for the data set "${setId}"`);
  const script = scriptId === undefined ? scripts[0] : scripts.find(({ id }) => id === scriptId);
  if (!script) throw new Error(`No demo story "${scriptId}" for the data set "${setId}"`);
  const project = compileScript(script);
  const match = matchVoice(project, voiceTranscript(setId));
  if (!match) throw new Error(`No line of "${script.id}" was found in the data set "${setId}"`);
  return { ...project, voice: match.voice };
}

/** The test transcript each voice demo of the player reads. */
export const DEMO_VOICE_SETS: Readonly<Record<string, string>> = {
  'uc-voice-001': 'voice-clean-read',
  'uc-voice-002': 'voice-pauses',
  'uc-voice-003': 'voice-quick-list',
  'uc-voice-005': 'voice-still-picture',
  'uc-voice-006': 'voice-still-picture',
  'uc-voice-007': 'voice-across-scenes',
};

/** Another story of a voice demo's words (its v2) on the time of the demo's transcript; other stories as they are. */
export function withDemoVoice(demoId: string, project: Project): Project {
  const setId = DEMO_VOICE_SETS[demoId];
  if (setId === undefined) return project;
  const match = matchVoice(project, voiceTranscript(setId));
  if (!match) throw new Error(`No line of the v2 of "${demoId}" was found in the data set "${setId}"`);
  return { ...project, voice: match.voice };
}
