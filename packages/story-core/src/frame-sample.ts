import { easeProgress } from './interpolate';
import { isStrokeContent } from './kinds';
import { sameLook } from './look';
import { flowPhase } from './stroke';
import type { Element, ElementFrameState, ElementState } from './types';

/** One element of the frame that `stateAt` draws: its state in the still or the move, and how far a text is typed and a number has counted. */

const HIDDEN_BOX: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 0 };
const VISIBLE_OPACITY = 0.001;

export function sampleElement(element: Element, state: ElementState | undefined, time: number): ElementFrameState {
  const stroke = isStrokeContent(element.content);
  const frame = frameFromState(element.id, state, stroke);
  if (element.content.kind === 'connector' && element.content.flow === 'forward') {
    return { ...frame, flowPhase: flowPhase(time) };
  }
  return frame;
}

function frameFromState(elementId: string, state: ElementState | undefined, stroke = false): ElementFrameState {
  if (!state) return hiddenFrame(elementId);
  const drawn = (state.draw ?? 1) > 0.001;
  return {
    elementId,
    ...state,
    visible: state.opacity > VISIBLE_OPACITY && (stroke ? drawn : state.width > 0 && state.height > 0),
  };
}

export function hiddenFrame(elementId: string): ElementFrameState {
  return { elementId, ...HIDDEN_BOX, visible: false };
}

/**
 * The look of a frame in a move (TT P5): the look of the element at the move's `to` end (or its `from` end when `to` has
 * no state of it), and, when both ends have a state and their looks differ (`sameLook`) and `share` < 1, `lookMove` with
 * the `from` end's look (null: its own) and `share`. A frame whose element has no look at the chosen end has neither field.
 */
export function looked(frame: ElementFrameState, from: ElementState | undefined, to: ElementState | undefined, share: number): ElementFrameState {
  const { look: _look, lookMove: _lookMove, ...bare } = frame;
  const look = (to ?? from)?.look;
  const clamped = Math.min(1, Math.max(0, share));
  const isMoving = from !== undefined && to !== undefined && !sameLook(from.look, to.look) && clamped < 1;
  return {
    ...bare,
    ...(look === undefined ? {} : { look }),
    ...(isMoving ? { lookMove: { from: from.look ?? null, share: clamped } } : {}),
  };
}

/** A typed text is complete at this share of its still's hold, before the line ends. */
export const TYPING_SHARE = 0.85;

export function typed(frame: ElementFrameState, isTyping: boolean, letters: number): ElementFrameState {
  return isTyping && letters < 1 ? { ...frame, letters } : frame;
}

/** A counting number has reached its value at this share of its still's hold at the latest, before the line ends. */
export const COUNTING_SHARE = 0.6;

/** A counting number counts for this long, whatever its value and however long the line is: quick, and the same in every story. */
export const COUNTING_SECONDS = 1;

/** Share of a count done `elapsed` seconds into a hold whose first segment lasts `segmentSeconds`. */
export function countedShare(elapsed: number, segmentSeconds: number): number {
  const seconds = Math.min(COUNTING_SECONDS, COUNTING_SHARE * segmentSeconds);
  return seconds <= 0 ? 1 : Math.max(0, elapsed / seconds);
}

/** A counting stat shows this share of its value, eased as a move is. `progress` is that of the count, over its share of the hold. */
export function counting(frame: ElementFrameState, isCounting: boolean, progress: number, countFrom?: number): ElementFrameState {
  if (!isCounting || progress >= 1) return frame;
  return { ...frame, counted: easeProgress('settle', progress), ...(countFrom != null ? { countFrom } : {}) };
}
