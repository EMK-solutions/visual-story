import { z } from 'zod';
import { GoogleRequestError, contentOf, postInteraction } from '../google-interactions';
import { readWav } from '@/lib/wav';
import type { SpeechVoice } from '@/lib/narration';
import { from24kTo16k } from './resample';
import { SpeakError, type SpeechService } from './types';

const MODEL = 'gemini-3.8-flash-tts';
const SOURCE_RATE = 24_000;

const MESSAGES = {
  missingKey: 'A generated voice needs a Google key. Add GEMINI_API_KEY to apps/story/.env.local and restart the app.',
  rejectedKey: 'Google rejected the key. Check GEMINI_API_KEY in apps/story/.env.local.',
  rateLimit:
    "Google's limit for this key is reached. Wait a minute and try again. If that does not help, the free amount of the day is used up: try again tomorrow.",
  timeout: 'Google did not answer within 3 minutes. Try again, or with a shorter script.',
  unreachable: 'Could not reach Google. Check the internet connection and try again.',
  badReply: "Google's answer had no usable sound. Try again.",
  failed: 'Google could not make the voice.',
} as const;

const replySchema = z.looseObject({ status: z.string().optional() });
const audioSchema = z.looseObject({ type: z.literal('audio'), data: z.string() });

function badReply(): SpeakError {
  return new SpeakError('bad-reply', MESSAGES.badReply);
}

/** The 24 kHz sound of an answer: the first audio content with text data. Exported for its tests. */
export function soundFromReply(reply: unknown): Int16Array {
  const parsed = replySchema.safeParse(reply);
  if (!parsed.success) throw badReply();
  if (parsed.data.status !== undefined && parsed.data.status !== 'completed') throw new SpeakError('failed', MESSAGES.failed);
  for (const content of contentOf(parsed.data)) {
    const audio = audioSchema.safeParse(content);
    if (!audio.success) continue;
    const read = readWav(new Uint8Array(Buffer.from(audio.data.data, 'base64')), SOURCE_RATE);
    if (!read.ok) throw badReply();
    return read.sound.samples;
  }
  throw badReply();
}

function speakError(error: GoogleRequestError): SpeakError {
  switch (error.failure) {
    case 'missing-key':
      return new SpeakError('no-key', MESSAGES.missingKey);
    case 'rejected-key':
      return new SpeakError('no-key', MESSAGES.rejectedKey);
    case 'rate-limit':
      return new SpeakError('rate-limit', MESSAGES.rateLimit);
    case 'timeout':
      return new SpeakError('timeout', MESSAGES.timeout);
    case 'unreachable':
      return new SpeakError('unreachable', MESSAGES.unreachable);
    case 'not-json':
      return badReply();
    case 'failed':
      return new SpeakError('failed', error.status === null ? MESSAGES.failed : `Google could not make the voice (error ${error.status}).`);
  }
}

/** The request tried in TS0.4. No `sample_rate`: the service refuses it. */
export const googleSpeech: SpeechService = {
  id: MODEL,
  async speak(text: string, voice: SpeechVoice, signal: AbortSignal): Promise<Float32Array> {
    const body = {
      model: MODEL,
      input: [{ type: 'user_input', content: [{ type: 'text', text: text.trim() }] }],
      response_format: { type: 'audio', mime_type: 'audio/wav' },
      generation_config: { speech_config: [{ voice }] },
    };
    let reply: unknown;
    try {
      reply = await postInteraction(body, signal);
    } catch (error) {
      throw error instanceof GoogleRequestError ? speakError(error) : error;
    }
    return from24kTo16k(soundFromReply(reply));
  },
};
