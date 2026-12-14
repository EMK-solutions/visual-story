/** Limits of a script and names of the voices. Pure: browser and server. */
export const SPEECH_VOICES = ['Sulafat', 'Charon', 'Achird'] as const;
export type SpeechVoice = (typeof SPEECH_VOICES)[number];
export const DEFAULT_SPEECH_VOICE: SpeechVoice = 'Sulafat';
/** About 2 minutes; the longest request of the trial had 363 words and 122 s. */
export const MAX_SCRIPT_WORDS = 360;
export const MAX_SCRIPT_CHARS = 4_000;

const HAS_CONTENT = /[\p{L}\p{N}]/u;
const WHITE_SPACE = /\s+/;

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** What is wrong with a script, in words for the author, or null. */
export function scriptProblem(text: string): string | null {
  const trimmed = text.trim();
  if (!HAS_CONTENT.test(trimmed)) return 'Write or paste a script first.';
  const words = trimmed.split(WHITE_SPACE).length;
  if (words > MAX_SCRIPT_WORDS) {
    return `The script has ${formatCount(words)} words. At most ${MAX_SCRIPT_WORDS} (about 2 minutes) can be read at once.`;
  }
  if (trimmed.length > MAX_SCRIPT_CHARS) {
    return `The script is too long. At most ${formatCount(MAX_SCRIPT_CHARS)} characters can be read at once.`;
  }
  return null;
}
