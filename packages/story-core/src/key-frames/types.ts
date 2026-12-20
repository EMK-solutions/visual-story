import { z } from 'zod';
import type { TransitionEase } from '../types';

/**
 * The storyboard answer of ADR-010 (key frames first): its vocabulary and schemas. A storyboard is a
 * spec v3 answer restricted to key pictures, with `keyVisuals` (the elements that recur) and a `hint`
 * into every key frame after the first: the words of the move, one sentence, the ids that stay.
 */

/** An element is seen above this opacity (as `areas/move-timing.ts`); also what `compare.ts` counts as seen. */
export const SEEN_OPACITY = 0.01;

/** The move words of a hint. */
export const HINT_MOVES = ['cut', 'fade', 'move', 'build', 'zoom-in', 'zoom-out', 'pan', 'count', 'morph', 'replace'] as const;
export type HintMove = (typeof HINT_MOVES)[number];
/** Lower case letters and digits, words joined by `-`, at most 40. */
export const KEY_VISUAL_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** `id`: the longest id of a key frame, an element or a scene (the studio keeps approvals and notes by these ids). */
export const KEY_FRAME_LIMITS = { keyVisuals: 12, name: 60, role: 160, hintText: 240, keeps: 30, moves: 3, id: 120 } as const;
/** The camera words: at most one in a hint. */
export const CAMERA_MOVES: readonly HintMove[] = ['zoom-in', 'zoom-out', 'pan'];

const unique = (list: readonly string[]): boolean => new Set(list).size === list.length;

export const keyFrameHintSchema = z.strictObject({
  /** 1 to 3 words that together say how the story gets into the frame, each once (product owner, 2026-12-19: not limited to one word). */
  moves: z.array(z.enum(HINT_MOVES)).min(1).max(KEY_FRAME_LIMITS.moves).refine(unique, 'lists a word twice'),
  text: z.string().trim().min(1).max(KEY_FRAME_LIMITS.hintText),
  keeps: z.array(z.string().min(1).max(KEY_FRAME_LIMITS.id)).max(KEY_FRAME_LIMITS.keeps).refine(unique, 'lists an id twice').default([]),
});
/** `{ moves, text, keeps }`, `keeps` `[]` when left out. */
export type KeyFrameHint = z.output<typeof keyFrameHintSchema>;

const isCamera = (move: HintMove): boolean => CAMERA_MOVES.includes(move);

/** The faults of a hint's words together, one per rule broken (`cut` alone, one camera word, `fade` only with a camera word); `[]` when they fit. */
export function moveCombinationFaults(frameId: string, moves: readonly HintMove[]): string[] {
  const faults: string[] = [];
  if (moves.includes('cut') && moves.length > 1) {
    faults.push(`Key frame "${frameId}": "cut" stands alone: the next frame is there at once, so no other word goes with it.`);
  }
  if (moves.filter(isCamera).length > 1) faults.push(`Key frame "${frameId}": at most one camera word (zoom-in, zoom-out, pan) in a hint.`);
  if (moves.includes('fade') && moves.some((move) => move !== 'fade' && !isCamera(move))) {
    faults.push(`Key frame "${frameId}": "fade" goes only with a camera word; for things that carry over, write "move", "replace" or "build".`);
  }
  return faults;
}

export const keyVisualSchema = z.strictObject({
  id: z.string().regex(KEY_VISUAL_ID),
  name: z.string().trim().min(1).max(KEY_FRAME_LIMITS.name),
  role: z.string().trim().min(1).max(KEY_FRAME_LIMITS.role),
  elementId: z.string().min(1).max(KEY_FRAME_LIMITS.id),
});
/** An element that recurs across the key frames: its id in `keyVisuals`, a short name, what it stands for, the element. */
export type KeyVisual = z.output<typeof keyVisualSchema>;

/** What code plays for one hint word: the move's length and ease (path always `straight`); a hint of several words through `movePlay`. */
export const HINT_MOVE_FACTS: Readonly<Record<HintMove, { durationSeconds: number; ease: TransitionEase }>> = {
  cut: { durationSeconds: 0.3, ease: 'linear' },
  fade: { durationSeconds: 1, ease: 'settle' },
  move: { durationSeconds: 1.2, ease: 'settle' },
  replace: { durationSeconds: 1.2, ease: 'settle' },
  morph: { durationSeconds: 1.4, ease: 'settle' },
  build: { durationSeconds: 1.6, ease: 'settle' },
  count: { durationSeconds: 1.6, ease: 'settle' },
  'zoom-in': { durationSeconds: 1.6, ease: 'settle' },
  'zoom-out': { durationSeconds: 1.6, ease: 'settle' },
  pan: { durationSeconds: 1.6, ease: 'settle' },
};

/** The words code assumes for a frame whose hint is missing or does not read (the fault is still reported). */
export const FALLBACK_MOVES: readonly HintMove[] = ['move'];

/** One move from several words: the longest word's length and that word's ease (on a tie, the first in `HINT_MOVES` order). No words: `FALLBACK_MOVES`. */
export function movePlay(moves: readonly HintMove[]): { durationSeconds: number; ease: TransitionEase } {
  const words = moves.length > 0 ? moves : FALLBACK_MOVES;
  const longest = HINT_MOVES.filter((move) => words.includes(move)).reduce((best, move) =>
    HINT_MOVE_FACTS[move].durationSeconds > HINT_MOVE_FACTS[best].durationSeconds ? move : best,
  );
  return { ...HINT_MOVE_FACTS[longest] };
}
