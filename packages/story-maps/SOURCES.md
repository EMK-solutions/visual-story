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
| Used for | `western-europe`, `europe`, `world` |

**Disputed borders** are drawn as Natural Earth draws them, by who controls the territory, not by who claims it, with one exception:

| Land | Natural Earth | Our maps | Decided |
|---|---|---|---|
| Crimea | Russia | Ukraine, with no border between them | Product owner, 2026-12-13 |

### Continents

`world` draws six continents, made from the same file by `scripts/build/continents.ts`: no second download. A country goes to the continent in its field `CONTINENT`, with these exceptions:

| Land | Our map | Why |
|---|---|---|
| Russia | Split along the Urals and the river Ural (`URAL_LINE`). Islands from Kaliningrad to Novaya Zemlya and Franz Josef Land are Europe | Product owner, 2026-12-13. The source has all of Russia in Europe |
| Cyprus, Northern Cyprus, the zone between them, the British bases there | Europe | Product owner, 2026-12-13. The source has them in Asia |
| Turkey, Georgia, Armenia, Azerbaijan, Kazakhstan | Asia, whole | As in the source, confirmed by the product owner, 2026-12-13 |
| Crimea | Ukraine, so Europe | See above |
| French Guiana; Guadeloupe and Martinique; Réunion and Mayotte | South America; North America; Africa | Parts of France in the source |
| Canary Islands, Ceuta, Melilla | Africa | Parts of Spain in the source |
| Hawaii | Oceania | Part of the USA in the source |
| Mauritius, Seychelles, Saint Helena; Maldives, British Indian Ocean Territory | Africa; Asia | The source calls them "Seven seas (open ocean)" |
| St. Lawrence Island, the far Aleutians | Not drawn | They lie beyond 169° W, where the map ends, and would stand at its other edge |
| Antarctica, and the other islands of the "Seven seas" | Not drawn | |

Islands under about 1,300 km² are left out (4 square map units, as on every map). The lines between countries are taken away after the projection (`dissolvedRings`), so no border inside a continent shows, disputed or not. The projection is Equal Earth, centred on 11° E: areas are true, and no country is cut at the edge.

`western-europe` and `europe` lie on Europe of this map only nearly, as they have another projection: the `place` is the box with the least distance over all corners (`isExact: false`).

## Natural Earth: regions of countries

| | |
|---|---|
| File | `ne_10m_admin_1_states_provinces.geojson`, 40,726,851 bytes |
| Version | `v5.1.2`, as above |
| Address | <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson> |
| Downloaded | 2026-12-13 |
| Licence, credit | As above: public domain, credit not required |
| Used for | `ch/cantons`, `de/laender` |

### The cantons of Switzerland

- Only the 26 features of Switzerland are read (`adm0_a3` = `CHE`), matched by `iso_3166_2`. The build stops when one is missing, is there twice or has no region in the config.
- The names are ours, those of the data set `customers-by-canton`: the file has "Zürich", "Genève" and "Sankt Gallen".
- The outline of Switzerland is that of the countries file: of 704 corners, 702 lie within 0.17 units of `western-europe` (2 px when the cantons fill the view), the furthest is 0.18 away. A test checks it.
- The map draws nothing around the country (`land: 'none'`). In a story its neighbours come from `western-europe` below it, which has the same projection, so `ch/cantons` lies on Switzerland exactly: that is the `place` in its index, found by `scripts/build/place-map.ts`.

### The states of Germany

- The 16 features of Germany (`adm0_a3` = `DEU`), read in the same way from the same file: no second download.
- The names are ours, in English as those of the cantons and of the data set `sales-by-state`: "Bavaria", "Hesse", "Lower Saxony". In a story, `name` gives any other, such as "Bayern".
- Seven settings are made by hand, after a look at all 16 names with figures at once. Brandenburg: the computed place is on Berlin, which lies in the middle of it, so the name sits in the north-west. Bremen: the name would hide the whole state, so it stands under it. Lower Saxony, Rhineland-Palatinate, Saxony-Anhalt and Schleswig-Holstein: name or figure would cover or touch those of a neighbour, such as Bremen or Saarland, so they sit a little aside. North Rhine-Westphalia: a little further south, where the land is wide enough for two lines and a figure in white. Berlin and Hamburg keep their name on them, though it reaches over the border a little: under them begins another state.
- The outline of Germany is that of the countries file: of the corners on the border, 99% and more lie within 0.17 units of `western-europe`, the furthest is 0.6 away (under 2 px when Germany fills the view). A test checks it.
- Ten small islands, such as Borkum, are on this map and not on `western-europe`, where land under 4 square units is left out. They appear off the coast when Germany opens. They stay, as whoever knows the coast would miss them.
- Lakes and the lagoons of the Baltic are not cut out, as on all our maps.

## Corrections

Corrections of borders are listed in `scripts/build/corrections.ts`. The build makes them on the source data before any map, so every map has them, and stops when it does not find the land to move.

## Levels of detail

Both are made from the source in one build and each is a complete map: `<map>.coarse.json`, and `<map>.fine.json` for a story that goes more than twice as close as a view of the whole map. `world` has only a coarse level, with corners from 0.4: a camera is close to it only until the map of the countries has taken over. The fine one keeps corners from 0.05 instead of 0.8 square map units, only on the lines of the regions (`simplifyDetailed` in `scripts/build/outlines.ts`). Neighbours share their corners in both. Boxes, names and land in the index come from the coarse level. How detailed each map is and the limits on its file sizes are in `scripts/build/config.ts`. `ch/cantons` has the same numbers, but its units are 11.5 times smaller on the ground, so even its coarse level has more detail than the fine one of `western-europe`. So it is with `de/laender`, whose units are 2.9 times smaller.

## Where a name sits

The middle of a country's name is at the height of the country's centre of area, halfway between its left and right borders there (`scripts/build/label-anchor.ts`). Only the country's largest piece of land counts. Where this looks wrong, `anchor: [longitude, latitude]` in `scripts/build/config.ts` sets the place by hand, with a comment saying why. Nine regions have one. Europe on `world`: the computed place is in Belarus, as Russia up to the Urals belongs to it. The United Kingdom: the computed place is in the narrow north of England, where its name would be the smallest on the map. Solothurn: it is shaped like a hook, and the computed place is in the bend, where the name would lie over its neighbours. These two names sit in the widest part instead. The six of Germany: see the [states of Germany](#the-states-of-germany).

The build also writes `labelRoom`, the width of the land around that place (the mean over the height of a line of letters). `story-core` picks the size of the name from it (`src/maps/label-size.ts`). `close` is the same for the view in which the country fills half of the frame: how close that is (`zoom`), the height of the name there (`y`), and the width of the land at its narrowest along a line of 40 px type (`room`) and of 24 px type (`smallRoom`). `land` is the land of the country in 32 strips from top to bottom, for each the left and right end of the widest piece that is land over its whole height, in thousandths of the width of the box (`scripts/build/land-strips.ts`). A large hole is left out, such as the Appenzells in St. Gallen; a small one such as San Marino may lie under a name. With it a name finds another place when a marker stands on its usual one. `labelSide: 'below'` puts the name under a country that it would cover; Luxembourg, Basel-Stadt, the two Appenzells and Bremen have it. Other small cantons keep their name on them, though it reaches over the border a little: under them begins the next canton, whose name it would seem to be. `shownCode` is the two-letter name on a picture where it is not the ISO code: `UK` for `GB`.

## Rebuild the maps

From the repository root:

```bash
pnpm --filter @visual-flow/story-maps fetch:sources        # downloads what is missing, refuses a changed file
pnpm --filter @visual-flow/story-maps build:maps           # writes the index in story-core and both levels of the outlines here
pnpm --filter @visual-flow/story-maps build:maps --check   # writes nothing, fails when a committed file is different
```

Maps and their regions are set in `scripts/build/config.ts`. CI has no source files and never runs the build; its tests read the generated files only.
