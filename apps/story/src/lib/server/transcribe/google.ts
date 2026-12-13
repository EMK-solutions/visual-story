import type { SpokenWord } from '@visual-flow/story-core';
import { z } from 'zod';
import { TranscribeError, type SoundFile, type TranscriptionService } from './types';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MODEL = 'gemini-transcribe-1';
const LANGUAGE = 'en-US';
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_BAD_REQUEST = 400;
const HTTP_RATE_LIMIT = 429;
const OFFSET_PATTERN = /^(\d+(?:\.\d+)?)s$/;

const MESSAGES = {
  missingKey: 'Transcription needs a Google key. Add GEMINI_API_KEY to apps/story/.env.local and restart the app.',
  rejectedKey: 'Google rejected the key. Check GEMINI_API_KEY in apps/story/.env.local.',
  rateLimit: "Google's limit for this key is reached. Wait a minute and try again.",
  timeout: 'Google did not answer within 2 minutes. Try again.',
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
  return new TranscribeError('bad-reply', MESSAGES.badReply);
}

function parseOffset(value: string | undefined): number | undefined {
  const match = value === undefined ? null : OFFSET_PATTERN.exec(value);
  if (!match) return undefined;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) ? seconds : undefined;
}

/** The list under `key`, or nothing: steps and content of other types are skipped. */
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
    throw new TranscribeError('failed', 'Google could not transcribe the recording.');
  }
  const words: SpokenWord[] = [];
  const annotations = (parsed.data.steps ?? []).flatMap((step) => listIn(step, 'content')).flatMap((content) => listIn(content, 'annotations'));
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

function apiKey(): string | undefined {
  for (const value of [process.env.GEMINI_API_KEY, process.env.GOOGLE_API_KEY]) {
    if (value !== undefined && value.trim() !== '') return value.trim();
  }
  return undefined;
}

async function errorFor(response: Response): Promise<TranscribeError> {
  const { status } = response;
  if (status === HTTP_UNAUTHORIZED || status === HTTP_FORBIDDEN) return new TranscribeError('no-key', MESSAGES.rejectedKey);
  if (status === HTTP_BAD_REQUEST) {
    const body = await response.text().catch(() => '');
    if (body.includes('API_KEY_INVALID') || body.includes('API key not valid')) return new TranscribeError('no-key', MESSAGES.rejectedKey);
  }
  if (status === HTTP_RATE_LIMIT) return new TranscribeError('rate-limit', MESSAGES.rateLimit);
  return new TranscribeError('failed', `Google could not transcribe the recording (error ${status}).`);
}

function fetchError(error: unknown): TranscribeError {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return new TranscribeError('timeout', MESSAGES.timeout);
  }
  if (error instanceof TypeError) return new TranscribeError('unreachable', MESSAGES.unreachable);
  return new TranscribeError('failed', 'Google could not transcribe the recording.');
}

/**
 * Plain `fetch`: the request is the one tried in VS1.1, nothing repeats it, and tests see what is sent.
 * `store: false` asks Google not to keep the request, sound included.
 */
export const googleTranscription: TranscriptionService = {
  id: MODEL,
  async transcribe(sound: SoundFile, signal: AbortSignal): Promise<SpokenWord[]> {
    const key = apiKey();
    if (!key) throw new TranscribeError('no-key', MESSAGES.missingKey);
    const body = {
      model: MODEL,
      store: false,
      input: [{ type: 'audio', data: Buffer.from(sound.bytes).toString('base64'), mime_type: sound.mimeType }],
      generation_config: {
        transcription_config: {
          mode: { type: 'verbatim', timestamp_granularities: ['word'] },
          language_codes: [LANGUAGE],
        },
      },
    };
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      throw fetchError(error);
    }
    if (!response.ok) throw await errorFor(response);
    let reply: unknown;
    try {
      reply = await response.json();
    } catch (error) {
      // Not JSON is a bad reply; anything else is a connection that broke, or the time limit.
      throw error instanceof SyntaxError ? badReply() : fetchError(error);
    }
    return wordsFromReply(reply);
  },
};
