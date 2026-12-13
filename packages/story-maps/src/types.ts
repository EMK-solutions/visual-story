import type { OutlineDetail } from '@visual-flow/story-core';

/** The outlines of one map as SVG path data, in the units of its index in `story-core`. */
export interface MapOutlines {
  /** Map id, for example `western-europe`. */
  id: string;
  /** `fine`: more corners on the lines of the regions, for a camera close to one. */
  detail: OutlineDetail;
  /** First 16 hex digits of the SHA-256 of `regions` and `land`; the same value stands in the index, as `hash` or `fineHash`. */
  hash: string;
  /** One path per region code; fill rule `evenodd`. */
  regions: Record<string, string>;
  /** Everything else in the window, as one path; it can't be highlighted. */
  land: string;
}
