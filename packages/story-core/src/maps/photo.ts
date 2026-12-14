/**
 * Photos that fill the outline of a lit region. A photo is the paint of its region: it shows as
 * strongly as the region is highlighted, so no step and no state speaks of it.
 */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Small letters, digits and "-", and one of the two endings: no folders and no addresses, so a story can't make a viewer's browser ask another server. */
export const PHOTO_FILE = /^[a-z0-9][a-z0-9-]*\.(jpg|webp)$/;

export const PHOTO_FILE_ISSUE = 'must be the name of a file in the photos folder, such as "alps.jpg": small letters, digits and "-", and the ending .jpg or .webp';

export const PHOTO_WITH_VALUE_ISSUE = 'it has a "photo" and a "value", but the photo would hide the colour that stands for the value; leave one of them out';

export const PHOTO = {
  /** How strong the black over the photo is, so that white words read on it. */
  veil: 0.2,
  /** The same on the sides of a raised country, which show the photo too, so that they belong to it whatever is on it. */
  sideVeil: 0.6,
  /** The picture is this much larger than the region on every side, as a share of the region's box. */
  room: 0.08,
  /** Half the way the picture goes, as the same share. Less than `room`, so its edge never shows. */
  drift: 0.06,
  /** Seconds for one round. */
  round: 40,
} as const;

/**
 * Where the picture of a region lies at a time of the story, in the units of `box`. It goes round
 * on a small ellipse: that has no turning point, so it never seems to stop or to jerk. It depends
 * on the time only, not on when the photo appeared, so a jump in the story gives the same picture.
 */
export function photoBox({ x, y, width, height }: Box, timeSeconds: number): Box {
  const angle = (2 * Math.PI * timeSeconds) / PHOTO.round;
  return {
    x: x + width * (PHOTO.drift * Math.cos(angle) - PHOTO.room),
    y: y + height * (PHOTO.drift * Math.sin(angle) - PHOTO.room),
    width: width * (1 + 2 * PHOTO.room),
    height: height * (1 + 2 * PHOTO.room),
  };
}
