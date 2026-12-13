/** The outlines of one map as SVG path data, in the units of its index in `story-core`. */
export interface MapOutlines {
  /** Map id, for example `western-europe`. */
  id: string;
  detail: 'coarse';
  /** First 16 hex digits of the SHA-256 of `regions` and `land`; the same value stands in the index. */
  hash: string;
  /** One path per region code; fill rule `evenodd`. */
  regions: Record<string, string>;
  /** Everything else in the window, as one path; it can't be highlighted. */
  land: string;
}
