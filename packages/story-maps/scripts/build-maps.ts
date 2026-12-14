/**
 * Builds every map of `build/config.ts` from the files in `sources/`: the index
 * in `story-core` and the outlines in this package, coarse and mostly also fine, always all together.
 * Usage: pnpm --filter @visual-flow/story-maps build:maps [--check]
 * `--check` writes nothing and fails when a committed file is different.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sources from '../sources.json';
import { buildMap, type BuiltMap } from './build/build-map';
import { MAP_CONFIGS, type MapConfig, type MapSource } from './build/config';
import { continentShapes } from './build/continents';
import { applyCorrections, CORRECTIONS } from './build/corrections';
import { formatIndex, formatOutlines } from './build/format';
import { countryFeatures, countryShapes, type SourceShape } from './build/geometry';
import { partShapes } from './build/parts';
import { placeOnMap } from './build/place-map';
import { readSource } from './build/sources';

interface Output {
  path: string;
  text: string;
  maxBytes: number;
}

const pathOf = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

async function readJson(name: string): Promise<unknown> {
  const source = sources.find((each) => each.name === name);
  if (!source) throw new Error(`${name} is not in sources.json`);
  return JSON.parse(new TextDecoder().decode(await readSource(source, pathOf('../sources'))));
}

async function readShapes(): Promise<Record<MapSource, SourceShape[]>> {
  const countries = applyCorrections(countryFeatures(await readJson('ne_10m_admin_0_countries.geojson')), CORRECTIONS);
  const parts = await readJson('ne_10m_admin_1_states_provinces.geojson');
  return { countries: countryShapes(countries), continents: continentShapes(countries), cantons: partShapes(parts, 'CHE'), laender: partShapes(parts, 'DEU') };
}

/** Every map, and where it lies on another one, for which all of them have to be there. */
function buildMaps(shapes: Readonly<Record<MapSource, readonly SourceShape[]>>): Array<{ config: MapConfig; built: Omit<BuiltMap, 'corners'> }> {
  const maps = MAP_CONFIGS.map((config) => ({ config, built: buildMap(shapes[config.from], config) }));
  return maps.map(({ config, built: { corners, ...built } }) => {
    const { place } = config;
    if (!place) return { config, built };
    const outer = maps.find((each) => each.config.id === place.map)?.built.index;
    if (!outer?.regions.some(({ code }) => code === place.region)) throw new Error(`${config.id}: there is no region ${place.region} on a map "${place.map}"`);
    return { config, built: { ...built, index: { ...built.index, place: { ...place, ...placeOnMap(built.index, outer, corners) } } } };
  });
}

function outputsOf({ id, maxBytes }: MapConfig, { index, outlines, fine }: Omit<BuiltMap, 'corners'>): Output[] {
  return [
    { path: pathOf(`../../story-core/src/maps/generated/${id}.index.json`), text: formatIndex(index), maxBytes: maxBytes.index },
    { path: pathOf(`../src/generated/${id}.coarse.json`), text: formatOutlines(outlines), maxBytes: maxBytes.coarse },
    ...(fine ? [{ path: pathOf(`../src/generated/${id}.fine.json`), text: formatOutlines(fine), maxBytes: maxBytes.fine ?? 0 }] : []),
  ];
}

/** Git may have changed the line endings of the committed file. */
async function isSame({ path, text }: Output): Promise<boolean> {
  return existsSync(path) && (await readFile(path, 'utf8')).replaceAll('\r\n', '\n') === text;
}

async function main(): Promise<void> {
  const flags = process.argv.slice(2);
  const isCheck = flags.includes('--check');
  if (flags.some((flag) => flag !== '--check')) throw new Error('usage: build:maps [--check]');

  const outputs = buildMaps(await readShapes()).flatMap(({ config, built }) => outputsOf(config, built));
  // All budgets first: the files of a map are written together or not at all.
  for (const { path, text, maxBytes } of outputs) {
    const bytes = Buffer.byteLength(text);
    if (bytes > maxBytes) throw new Error(`${path}: ${bytes} bytes, budget ${maxBytes}`);
  }
  for (const output of outputs) {
    if (isCheck) {
      if (!(await isSame(output))) throw new Error(`${output.path} is not what the build makes: run build:maps`);
    } else {
      await mkdir(dirname(output.path), { recursive: true });
      await writeFile(output.path, output.text);
    }
    process.stdout.write(`${isCheck ? 'same' : 'written'}: ${output.path} (${Buffer.byteLength(output.text)} of ${output.maxBytes} bytes)\n`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`ERROR: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
