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

**Disputed borders** are drawn as Natural Earth draws them: by who controls the territory, not by who claims it.

## Rebuild the maps

From the repository root:

```bash
pnpm --filter @visual-flow/story-maps fetch:sources        # downloads what is missing, refuses a changed file
pnpm --filter @visual-flow/story-maps build:maps           # writes the index in story-core and the outlines here
pnpm --filter @visual-flow/story-maps build:maps --check   # writes nothing, fails when a committed file is different
```

Maps and their regions are set in `scripts/build/config.ts`. CI has no source files and never runs the build; its tests read the generated files only.
