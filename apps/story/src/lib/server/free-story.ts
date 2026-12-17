import type { FreeSegment } from '@visual-flow/story-core';

/** What is recorded about one attempt of the free agent. */
export interface FreeAttemptReport {
  seconds: number;
  answerChars: number;
  faults: string[];
}

/** The user message: the guide, the numbered segments, and the faults of the last answer when there are some. */
export function freePrompt(guide: string, segments: readonly FreeSegment[], note?: string): string {
  const lines = segments.map(({ id, text }) => `${id}: ${text}`).join('\n');
  const parts = [guide.trim(), `## The script\n\nThere are ${segments.length} speech segments:\n\n${lines}`];
  if (note && note.trim() !== '') parts.push(freeNote(note));
  return parts.join('\n\n');
}

/** The follow-up message of a retry: the faults of the last answer, and the demand for the whole corrected JSON. */
export function freeNote(faults: string): string {
  return `## Faults of your last answer\n\n${faults.trim()}\n\nAnswer with the whole corrected JSON object, nothing else.`;
}

/** The message that asks for a revision after a designer looked at the drawn pictures of the answer. */
export function reviseNote(notes: string): string {
  return `## A designer looked at the pictures of your story\n\n${notes.trim()}\n\nRevise the story so that every note is fixed, keeping what works. Answer with the whole corrected JSON object, nothing else.`;
}
