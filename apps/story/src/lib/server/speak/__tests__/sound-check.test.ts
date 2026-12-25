import { describe, expect, it } from 'vitest';
import { encodeSamples, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { checkSpeechSound } from '../sound-check';

/** A tone of `loud` seconds, then silence up to `seconds`. */
function wav(seconds: number, loud = seconds): Uint8Array {
  const samples = new Int16Array(seconds * VOICE_SAMPLE_RATE);
  for (let i = 0; i < loud * VOICE_SAMPLE_RATE; i += 1) samples[i] = Math.round(8000 * Math.sin(i / 8));
  return new Uint8Array(encodeSamples(samples));
}
const words = (count: number): string => Array.from({ length: count }, () => 'word').join(' ');

describe('checkSpeechSound', () => {
  it('takes a sound that is audible and fits its text', () => {
    expect(() => checkSpeechSound(wav(12), words(20))).not.toThrow();
  });

  it.each([
    ['silent', wav(10, 0)],
    ['mostly silent', wav(20, 1)],
  ])('refuses a %s sound', (_what, sound) => {
    expect(() => checkSpeechSound(sound, words(20))).toThrow('silent');
  });

  it('refuses a sound far longer than its text', () => {
    expect(() => checkSpeechSound(wav(40), words(20))).toThrow('far too long');
  });
});
