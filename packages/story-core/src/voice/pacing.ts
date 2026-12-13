/** How items follow the words of a line: every time of it in one place, in seconds. */

/** An item starts this long before its word, and a picture this long before its first word. */
export const LEAD_SECONDS = 0.2;
/** How long an item takes to arrive. */
export const ARRIVAL_SECONDS = 0.6;
/** The same when the line ends too soon. */
export const SHORTEST_ARRIVAL_SECONDS = 0.25;
/** At least this between the starts of two named items. */
export const NAME_STEP_SECONDS = 0.1;
/** Items after the last named one start at least this much later. */
export const UNNAMED_STEP_SECONDS = 0.2;
/** A connecting line draws this long, after both its ends are there. */
export const LINE_DRAW_SECONDS = 0.3;
/** The picture is complete this long before the next beat starts. */
export const CUE_REST_SECONDS = 0.05;
