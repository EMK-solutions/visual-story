# Sources of the map data

The exact files, with address, size and hash, are in [`sources.json`](./sources.json). They are downloaded into `sources/`, which git ignores. Only the generated files are committed.

## Natural Earth: countries

| | |
|---|---|
| File | `ne_10m_admin_0_countries.geojson` |
| Version | `v5.1.2`, a fixed tag of Natural Earth's own repository |
| Address | <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson> |
| Downloaded | 2026-12-13 |
| Licence | Public domain, any use including commercial ([terms](https://www.naturalearthdata.com/about/terms-of-use/)) |
| Credit | Not required. Suggested text: "Made with Natural Earth" |
| Used for | `western-europe` |

**Disputed borders** are drawn as Natural Earth draws them, by who controls the territory, not by who claims it, with one exception:

| Land | Natural Earth | Our maps | Decided |
|---|---|---|---|
| Crimea | Russia | Ukraine, with no border between them | Product owner, 2026-12-13 |

Such corrections are listed in `scripts/build/corrections.ts`. The build makes them on the source data before any map, so every map has them, and stops when it does not find the land to move.

## Levels of detail

Both are made from the file above in one build and each is a complete map: `<map>.coarse.json`, and `<map>.fine.json` for a story that goes more than twice as close as a view of the whole map. The fine one keeps corners from 0.05 instead of 0.8 square map units, only on the lines of the regions (`simplifyDetailed` in `scripts/build/outlines.ts`). Neighbours share their corners in both. Boxes, names and land in the index come from the coarse level. Limits on the file sizes are in `scripts/build/config.ts`.

## Where a name sits

The middle of a country's name is at the height of the country's centre of area, halfway between its left and right borders there (`scripts/build/label-anchor.ts`). Only the country's largest piece of land counts. Where this looks wrong, `anchor: [longitude, latitude]` in `scripts/build/config.ts` sets the place by hand, with a comment saying why. Today only the United Kingdom has one: the computed place is in the narrow north of England, where its name would be the smallest on the map. It sits in the widest part instead.

The build also writes `labelRoom`, the width of the land around that place (the mean over the height of a line of letters). `story-core` picks the size of the name from it (`src/maps/label-size.ts`). `close` is the same for the view in which the country fills half of the frame: how close that is (`zoom`), the height of the name there (`y`), and the width of the land at its narrowest along a line of 40 px type (`room`) and of 24 px type (`smallRoom`). `land` is the land of the country in 32 strips from top to bottom, for each the left and right end of the widest piece that is land over its whole height, in thousandths of the width of the box (`scripts/build/land-strips.ts`). With it a name finds another place when a marker stands on its usual one. `labelSide: 'below'` puts the name under a country that it would cover; only Luxembourg has it. `shownCode` is the two-letter name on a picture where it is not the ISO code: `UK` for `GB`.

## Rebuild the maps

From the repository root:

```bash
pnpm --filter @visual-flow/story-maps fetch:sources        # downloads what is missing, refuses a changed file
pnpm --filter @visual-flow/story-maps build:maps           # writes the index in story-core and both levels of the outlines here
pnpm --filter @visual-flow/story-maps build:maps --check   # writes nothing, fails when a committed file is different
```

Maps and their regions are set in `scripts/build/config.ts`. CI has no source files and never runs the build; its tests read the generated files only.
