import { frameLevels } from '../transcribe/sound-levels';
import { readVoiceWav } from '@/lib/wav';
import { SpeakError } from './types';

/** A frame above this level is taken for sound. A generated voice speaks far above it. */
const AUDIBLE_DB = -50;
/** Speech with its pauses is audible in well above this share of the frames. */
const MIN_AUDIBLE_SHARE = 0.2;
/** A word takes about 0.4 s; this leaves room for numbers, names and a slow reader. */
const MOST_SECONDS_PER_WORD = 0.9;
const MOST_EXTRA_SECONDS = 15;

/** Refuses a generated sound that is mostly silent, or far longer than its text takes to read. */
export function checkSpeechSound(wav: Uint8Array, text: string): void {
  const read = readVoiceWav(wav);
  if (!read.ok) throw new SpeakError('bad-reply', "Google's answer had no usable sound. Try again.");
  const words = text.match(/\S+/g)?.length ?? 0;
  if (read.sound.durationSeconds > words * MOST_SECONDS_PER_WORD + MOST_EXTRA_SECONDS) {
    throw new SpeakError('bad-reply', "Google's sound was far too long for the text. Try again.");
  }
  const levels = frameLevels(read.sound.samples);
  const audible = levels.filter((level) => level > AUDIBLE_DB).length;
  if (audible < levels.length * MIN_AUDIBLE_SHARE) throw new SpeakError('bad-reply', "Google's sound was silent. Try again.");
}
