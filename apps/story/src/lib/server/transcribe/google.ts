import type { SpokenWord } from '@visual-flow/story-core';
import { z } from 'zod';
import { contentOf, GoogleRequestError, postInteraction } from '../google-interactions';
import { TranscribeError, type SoundFile, type TranscriptionService } from './types';

const MODEL = 'gemini-transcribe-1';
const LANGUAGE = 'en-US';
const OFFSET_PATTERN = /^(\d+(?:\.\d+)?)s$/;

const MESSAGES = {
  missingKey: 'Transcription needs a Google key. Add GEMINI_API_KEY to apps/story/.env.local and restart the app.',
  rejectedKey: 'Google rejected the key. Check GEMINI_API_KEY in apps/story/.env.local.',
  rateLimit: "Google's limit for this key is reached. Wait a minute and try again.",
  timeout: 'Google did not answer in time. Try again.',
  unreachable: 'Could not reach Google. Check the internet connection and try again.',
  badReply: "Google's answer had no usable word times. Try again.",
} as const;

const replySchema = z.looseObject({
  status: z.string().optional(),
  steps: z.array(z.unknown()).optional(),
});

const wordInfoSchema = z.looseObject({
  type: z.literal('word_info'),
  text: z.string(),
  start_offset: z.string().optional(),
  end_offset: z.string().optional(),
});

function badReply(): TranscribeError {
  return new TranscribeError('bad-reply', MESSAGES.badReply, true);
}

function parseOffset(value: string | undefined): number | undefined {
  const match = value === undefined ? null : OFFSET_PATTERN.exec(value);
  if (!match) return undefined;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) ? seconds : undefined;
}

function listIn(value: unknown, key: string): unknown[] {
  if (typeof value !== 'object' || value === null) return [];
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) ? list : [];
}

function isWordInfo(value: unknown): boolean {
  return typeof value === 'object' && value !== null && (value as { type?: unknown }).type === 'word_info';
}

/** Words of a reply of the interactions endpoint, in order. Exported for its tests. */
export function wordsFromReply(reply: unknown): SpokenWord[] {
  const parsed = replySchema.safeParse(reply);
  if (!parsed.success) throw badReply();
  if (parsed.data.status !== undefined && parsed.data.status !== 'completed') {
    throw new TranscribeError('failed', 'Google could not transcribe the recording.', parsed.data.status !== 'failed');
  }
  const words: SpokenWord[] = [];
  const annotations = contentOf(parsed.data).flatMap((content) => listIn(content, 'annotations'));
  for (const annotation of annotations.filter(isWordInfo)) {
    const info = wordInfoSchema.safeParse(annotation);
    if (!info.success) throw badReply();
    const text = info.data.text.trim();
    if (text === '') continue;
    // Google leaves out zero values, so only the very first start may be missing.
    const startSeconds = info.data.start_offset === undefined && words.length === 0 ? 0 : parseOffset(info.data.start_offset);
    const endSeconds = parseOffset(info.data.end_offset);
    if (startSeconds === undefined || endSeconds === undefined) throw badReply();
    words.push({ text, startSeconds, endSeconds });
  }
  return words;
}

function transcribeError(error: GoogleRequestError): TranscribeError {
  switch (error.failure) {
    case 'missing-key':
      return new TranscribeError('no-key', MESSAGES.missingKey);
    case 'rejected-key':
      return new TranscribeError('no-key', MESSAGES.rejectedKey);
    case 'rate-limit':
      return new TranscribeError('rate-limit', MESSAGES.rateLimit);
    case 'timeout':
      return new TranscribeError('timeout', MESSAGES.timeout);
    case 'unreachable':
      return new TranscribeError('unreachable', MESSAGES.unreachable);
    case 'not-json':
      return badReply();
    case 'failed':
      return new TranscribeError(
        'failed',
        error.status === null ? 'Google could not transcribe the recording.' : `Google could not transcribe the recording (error ${error.status}).`,
      );
  }
}

/** The request is the one tried in VS1.1; `postInteraction` sends it with `store: false`. */
export const googleTranscription: TranscriptionService = {
  id: MODEL,
  async transcribe(sound: SoundFile, signal: AbortSignal): Promise<SpokenWord[]> {
    const body = {
      model: MODEL,
      input: [{ type: 'audio', data: Buffer.from(sound.bytes).toString('base64'), mime_type: sound.mimeType }],
      generation_config: {
        transcription_config: {
          mode: { type: 'verbatim', timestamp_granularities: ['word'] },
          language_codes: [LANGUAGE],
        },
      },
    };
    let reply: unknown;
    try {
      reply = await postInteraction(body, signal);
    } catch (error) {
      throw error instanceof GoogleRequestError ? transcribeError(error) : error;
    }
    return wordsFromReply(reply);
  },
};
