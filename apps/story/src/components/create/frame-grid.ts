/** The grid of *All*: its tiles are narrower for a vertical story, so that a row is not three times as high. */
export const frameGrid = (isPortrait: boolean): string =>
  `grid gap-3 ${isPortrait ? 'grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]'}`;
