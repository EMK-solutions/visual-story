import { hasSameWords, splitSegments } from '@visual-flow/story-core';
import { MAX_SCRIPT_CHARS, MAX_SCRIPT_WORDS } from '@/lib/narration';

/** What one request for a generated voice reads: a scene, or a piece of a long one. Client-safe. */
export interface SpeechPiece {
  text: string;
  /** The speech segments of the piece, or cut pieces of one. */
  lines: string[];
}

/** A text and the white space before it. */
interface Chunk {
  text: string;
  before: string;
}

const isWithinLimits = (text: string): boolean => text.length <= MAX_SCRIPT_CHARS && (text.match(/\S+/g)?.length ?? 0) <= MAX_SCRIPT_WORDS;

/** Whether there is anything to say: not for white space or marks alone. */
export const hasSpokenWord = (text: string): boolean => !hasSameWords(text, '');

/** Chunks side by side, as many in each group as the limits allow. One chunk above the limits is a group of its own. */
function grouped(chunks: readonly Chunk[]): { text: string; before: string; chunks: Chunk[] }[] {
  const groups: { text: string; before: string; chunks: Chunk[] }[] = [];
  for (const chunk of chunks) {
    const last = groups.at(-1);
    const joined = last === undefined ? null : `${last.text}${chunk.before}${chunk.text}`;
    if (last !== undefined && joined !== null && isWithinLimits(joined)) groups[groups.length - 1] = { ...last, text: joined, chunks: [...last.chunks, chunk] };
    else groups.push({ text: chunk.text, before: chunk.before, chunks: [chunk] });
  }
  return groups;
}

/** A segment above the limits, cut between its words. */
function cutSegment(segment: Chunk): Chunk[] {
  if (isWithinLimits(segment.text)) return [segment];
  const words = [...segment.text.matchAll(/(\s*)(\S+)/g)].map(([, before, text], index): Chunk => ({ text, before: index === 0 ? segment.before : before }));
  return grouped(words).map(({ text, before }) => ({ text, before }));
}

/** The words of a scene in pieces that the service reads at once, cut between speech segments; [] without a word. */
export function speechPieces(speech: string): SpeechPiece[] {
  return grouped(splitSegments(speech).flatMap(cutSegment))
    .filter(({ text }) => hasSpokenWord(text))
    .map(({ text, chunks }) => ({ text, lines: chunks.map((chunk) => chunk.text) }));
}
