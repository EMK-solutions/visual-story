/** The drift check, pure part: each text as the browser drew it, against its element's box and the room that box gives it (TM P4, D5; overflow rule TM P5.4). */

/** The kinds of text the stage marks: texts, lanes, and a stat's number and label (TM P5, D4). */
export type DriftKind = 'statement' | 'title' | 'caption' | 'body' | 'lane' | 'stat-number' | 'stat-label';
export const DRIFT_KINDS: readonly DriftKind[] = ['statement', 'title', 'caption', 'body', 'lane', 'stat-number', 'stat-label'];

export interface TextRect { left: number; top: number; width: number; height: number }

export interface DrawnText {
  elementId: string;
  kind: DriftKind;
  /** The words as drawn, white space collapsed. */
  text: string;
  /** The element's box (the unrounded computed width and height of its article), design px. */
  box: { width: number; height: number };
  /** The room the words have, design px. */
  room: { width: number; height: number };
  /** Where the room's top left lies in the element's box (its border box), design px. */
  roomAt: { left: number; top: number };
  /** The rects of the words, design px, relative to the room's top left. */
  rects: readonly TextRect[];
  /** CSS line height of the words, design px. */
  lineHeight: number;
  /**
   * What the browser cuts of these words, design px, on an axis only where an element's computed `overflow-x` /
   * `overflow-y` clips (not `visible`): the span's scroll minus client size, and for each element above it up to its
   * article how far the span's words pass that element's padding box. So "…" and line clamps count, glyphs taller than
   * a line box that nothing clips do not (TM P5.4), and another span's overflow is not blamed on this one (TM P5.fix).
   */
  clipped: { x: number; y: number };
}

export interface DrawnLine { left: number; right: number; top: number; bottom: number }

export interface TextDrift {
  elementId: string;
  kind: DriftKind;
  text: string;
  box: { width: number; height: number };
  room: { width: number; height: number };
  lines: number;
  /** The widest line. */
  wordsWidth: number;
  /** From the top of the first line to the bottom of the last. */
  wordsHeight: number;
  /** How far the drawn lines reach past the element's box (its border box), both sides together, or what is clipped, whichever is larger (TM P5.4: no longer against the room). */
  overflowX: number;
  overflowY: number;
  /** Room left beside the widest line; 0 when it overflows. */
  slack: number;
  fit: 'overflow' | 'fits';
}

export interface DriftSummary { texts: number; overflowing: number; maxOverflow: number; meanSlack: number }

/** Overflow up to this (design px) still fits: sub-pixel layout and the canvas error (P3: under 1%). */
export const DRIFT_TOLERANCE = 1;

const middleOf = (top: number, bottom: number): number => (top + bottom) / 2;

/** Rects grouped into drawn lines: rects with width or height 0 are left out; a rect joins the line whose vertical middle is within half `lineHeight` of its own; each line spans its rects. Lines top to bottom. */
export function drawnLines(rects: readonly TextRect[], lineHeight: number): DrawnLine[] {
  const lines: DrawnLine[] = [];
  for (const rect of rects) {
    if (rect.width === 0 || rect.height === 0) continue;
    const bottom = rect.top + rect.height;
    const middle = middleOf(rect.top, bottom);
    const index = lines.findIndex((line) => Math.abs(middleOf(line.top, line.bottom) - middle) <= lineHeight / 2);
    const own: DrawnLine = { left: rect.left, right: rect.left + rect.width, top: rect.top, bottom };
    if (index === -1) {
      lines.push(own);
      continue;
    }
    const line = lines[index] as DrawnLine;
    lines[index] = { left: Math.min(line.left, own.left), right: Math.max(line.right, own.right), top: Math.min(line.top, own.top), bottom: Math.max(line.bottom, own.bottom) };
  }
  return [...lines].sort((a, b) => a.top - b.top);
}

/** How far the drawn lines reach past the element's box on each side, both sides of an axis together. */
function spills(lines: readonly DrawnLine[], drawn: DrawnText): { x: number; y: number } {
  const first = lines[0];
  const last = lines[lines.length - 1];
  if (first === undefined || last === undefined) return { x: 0, y: 0 };
  const left = Math.min(...lines.map((line) => line.left)) + drawn.roomAt.left;
  const right = Math.max(...lines.map((line) => line.right)) + drawn.roomAt.left;
  const top = first.top + drawn.roomAt.top;
  const bottom = last.bottom + drawn.roomAt.top;
  return {
    x: Math.max(0, -left) + Math.max(0, right - drawn.box.width),
    y: Math.max(0, -top) + Math.max(0, bottom - drawn.box.height),
  };
}

export function textDrift(drawn: DrawnText): TextDrift {
  const lines = drawnLines(drawn.rects, drawn.lineHeight);
  const first = lines[0];
  const last = lines[lines.length - 1];
  const wordsWidth = lines.reduce((widest, line) => Math.max(widest, line.right - line.left), 0);
  const wordsHeight = first !== undefined && last !== undefined ? last.bottom - first.top : 0;
  const spill = spills(lines, drawn);
  const overflowX = Math.max(spill.x, drawn.clipped.x);
  const overflowY = Math.max(spill.y, drawn.clipped.y);
  return {
    elementId: drawn.elementId,
    kind: drawn.kind,
    text: drawn.text,
    box: drawn.box,
    room: drawn.room,
    lines: lines.length,
    wordsWidth,
    wordsHeight,
    overflowX,
    overflowY,
    slack: overflowX <= DRIFT_TOLERANCE ? Math.max(0, drawn.room.width - wordsWidth) : 0,
    fit: Math.max(overflowX, overflowY) > DRIFT_TOLERANCE ? 'overflow' : 'fits',
  };
}

const overflowOf = (drift: TextDrift): number => Math.max(drift.overflowX, drift.overflowY);

/** `texts`, how many overflow, the largest `max(overflowX, overflowY)`, the mean slack of those that fit (0 when none). */
export function driftSummary(drifts: readonly TextDrift[]): DriftSummary {
  const fitting = drifts.filter((drift) => drift.fit === 'fits');
  return {
    texts: drifts.length,
    overflowing: drifts.length - fitting.length,
    maxOverflow: drifts.reduce((most, drift) => Math.max(most, overflowOf(drift)), 0),
    meanSlack: fitting.length === 0 ? 0 : fitting.reduce((sum, drift) => sum + drift.slack, 0) / fitting.length,
  };
}

/** Overflowing first (largest `max(overflowX, overflowY)` first), then the rest by slack, largest first; ties keep their order. */
export function sortDrifts(drifts: readonly TextDrift[]): TextDrift[] {
  const rank = (drift: TextDrift): number => (drift.fit === 'overflow' ? 0 : 1);
  return [...drifts].sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? overflowOf(b) - overflowOf(a) : b.slack - a.slack));
}
