/** What one run and one story may hold. Client-safe: the pages say it before a run is asked for. */

/** The most one run may make. */
export const RUN_LIMITS = { segments: 80, segmentChars: 600, scenes: 12 } as const;
/** The most a story made scene by scene, or updated, may hold. */
export const STORY_LIMITS = { segments: 200, scenes: 40 } as const;
