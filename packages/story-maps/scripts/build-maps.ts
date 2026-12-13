/**
 * Builds every map of `build/config.ts` from the files in `sources/`: the index
 * in `story-core` and the coarse and fine outlines in this package, always all together.
 * Usage: pnpm --filter @visual-flow/story-maps build:maps [--check]
 * `--check` writes nothing and fails when a committed file is different.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sources from '../sources.json';
import { buildMap } from './build/build-map';
import { COUNTRIES_FILE, MAP_CONFIGS, MAX_FINE_BYTES, MAX_INDEX_BYTES, MAX_OUTLINE_BYTES, type MapConfig } from './build/config';
import { applyCorrections, CORRECTIONS } from './build/corrections';
import { formatIndex, formatOutlines } from './build/format';
import { countryFeatures, type CountryFeature } from './build/geometry';
import { readSource } from './build/sources';

interface Output {
  path: string;
  text: string;
  maxBytes: number;
}

const pathOf = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

async function readCountries(): Promise<CountryFeature[]> {
  const source = sources.find(({ name }) => name === COUNTRIES_FILE);
  if (!source) throw new Error(`${COUNTRIES_FILE} is not in sources.json`);
  const content = await readSource(source, pathOf('../sources'));
  return applyCorrections(countryFeatures(JSON.parse(new TextDecoder().decode(content))), CORRECTIONS);
}

function outputsOf(features: readonly CountryFeature[], config: MapConfig): Output[] {
  const { index, outlines, fine } = buildMap(features, config);
  return [
    { path: pathOf(`../../story-core/src/maps/generated/${config.id}.index.json`), text: formatIndex(index), maxBytes: MAX_INDEX_BYTES },
    { path: pathOf(`../src/generated/${config.id}.coarse.json`), text: formatOutlines(outlines), maxBytes: MAX_OUTLINE_BYTES },
    { path: pathOf(`../src/generated/${config.id}.fine.json`), text: formatOutlines(fine), maxBytes: MAX_FINE_BYTES },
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

  const features = await readCountries();
  const outputs = MAP_CONFIGS.flatMap((config) => outputsOf(features, config));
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
