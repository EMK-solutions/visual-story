import { createHash } from 'node:crypto';
import type { ChatMessage } from '@visual-flow/story-core';

/** The request that the harness's own model answers, as one text and in parts. Pure. */

/** The most characters of one part: about 10,000 tokens at worst, which is what Codex keeps of a tool answer. */
export const REQUEST_PART_CHARS = 30_000;
/** A part ends at a good place when there is one within so many characters before the limit. */
const BREAK_WINDOW_CHARS = 2_000;
/** After which a part may end, the best first: a paragraph, a JSON entry on its line, a line, an entry within a line, a word. */
const BREAKS = ['\n\n', '},\n', '\n', '},', ' '] as const;

const HEADINGS: Readonly<Record<ChatMessage['role'], string>> = {
  system: '===== GUIDE =====',
  user: '===== REQUEST =====',
  assistant: '===== THE STORYBOARD SO FAR, AS YOUR OWN EARLIER ANSWER =====',
};

const HOW_TO_ANSWER = [
  '===== HOW TO SEND YOUR ANSWER =====',
  'Write the JSON object that the guide asks for. What the person asked you for about the pictures counts too, within the rules of the guide. Do not print it for the person: send it as "answer" to submit_own_model_answer, with the same storyboardId, editionId, mode, sceneIds and baseVersionId as in this request, and the name of your model as "model". The server checks it and says what to correct. You have at most 3 answers.',
];

/** All turns under headings, and at the end how to answer. */
export function requestText(messages: readonly ChatMessage[]): string {
  return [...messages.flatMap(({ role, content }) => [HEADINGS[role], content]), ...HOW_TO_ANSWER].join('\n\n');
}

/** Where the part that begins at `start` ends. */
function partEnd(text: string, start: number): number {
  const limit = start + REQUEST_PART_CHARS;
  if (limit >= text.length) return text.length;
  for (const mark of BREAKS) {
    const at = text.lastIndexOf(mark, limit - mark.length);
    if (at >= 0 && at + mark.length > limit - BREAK_WINDOW_CHARS) return at + mark.length;
  }
  const isInsideCharacter = /^[\uD800-\uDBFF][\uDC00-\uDFFF]$/.test(text.slice(limit - 1, limit + 1));
  return isInsideCharacter ? limit - 1 : limit;
}

/** Cut after a paragraph, a JSON entry, a line or a word in the last 2,000 characters of a part, else at the limit, never inside a character. Joined they are the text. */
export function requestParts(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  do {
    const end = partEnd(text, start);
    parts.push(text.slice(start, end));
    start = end;
  } while (start < text.length);
  return parts;
}

/** Tells whether a request or an answer is the same as before, without keeping it. */
export const textHash = (text: string): string => createHash('sha256').update(text).digest('hex');
