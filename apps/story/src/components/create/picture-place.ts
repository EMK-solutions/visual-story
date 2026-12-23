import { speakerOf, viewportOf, type FramePart, type Project, type ViewBox } from '@visual-flow/story-core';

/** Where the animation and the speaker are on the picture of a frame at rest. Pure. */

type Box = FramePart['box'];

/** Shares of the output, 0 to 1. */
export interface PicturePlace {
  /** Where the animation shows: the parts of a frame are shares of it. */
  viewport: Box;
  /** The speaker; null: there is none. */
  slot: Box | null;
}

const WHOLE_OUTPUT: PicturePlace = { viewport: { x: 0, y: 0, width: 1, height: 1 }, slot: null };

/** The place of a frame. An unknown one: the whole output, without a speaker. */
export function picturePlace(project: Project, snapshotId: string): PicturePlace {
  const snapshot = project.story.snapshots.find(({ id }) => id === snapshotId);
  if (!snapshot) return WHOLE_OUTPUT;
  const { designWidth, designHeight } = project.frame;
  const shares = ({ x, y, width, height }: ViewBox): Box => ({ x: x / designWidth, y: y / designHeight, width: width / designWidth, height: height / designHeight });
  const speaker = speakerOf(project, snapshot);
  return { viewport: shares(viewportOf(project, snapshot)), slot: speaker && shares(speaker.slot) };
}

/** A box as the style of an absolute child of what it is a share of. */
export const placeStyle = ({ x, y, width, height }: Box) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });

const isInside = ({ x, y, width, height }: Box, at: { x: number; y: number }): boolean => at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height;

/** Whether a point, in shares of the viewport, is on the animation and not on the speaker. */
export function isOnAnimation({ viewport, slot }: PicturePlace, { x, y }: { x: number; y: number }): boolean {
  const onOutput = { x: viewport.x + x * viewport.width, y: viewport.y + y * viewport.height };
  return isInside({ x: 0, y: 0, width: 1, height: 1 }, { x, y }) && !(slot && isInside(slot, onOutput));
}
