import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { findPatterns, type PatternEntry } from './gallery';
import { galleryRoot, readMarks } from './gallery-marks';
import { v2Dir } from './use-cases-v2';
import type { GalleryVersionFile } from '@/lib/gallery-types';

/**
 * The stories the author marked best in the pattern gallery (`gallery/marks.json`, field `best`),
 * found where the key frames and the player list them.
 */

interface BestVersion {
  entry: PatternEntry;
  version: GalleryVersionFile;
}

/** Each pattern's best version; a best id that names no version of the pattern is skipped. */
async function bestVersions(root: string): Promise<BestVersion[]> {
  const [{ best }, { entries }] = await Promise.all([readMarks(root), findPatterns(root)]);
  return entries.flatMap((entry) => {
    const id = best[entry.pattern.id];
    const version = id === undefined ? undefined : entry.pattern.versions.find((each) => each.id === id);
    return version ? [{ entry, version }] : [];
  });
}

/** The key-frames source key of each best version: a file version is `gallery:<pattern>/<version>`, a fixture version is `demo:<fixture>`. */
export async function bestSourceKeys(root: string = galleryRoot()): Promise<Set<string>> {
  const keys = (await bestVersions(root)).map(({ entry, version }) => (version.fixture !== undefined ? `demo:${version.fixture}` : `gallery:${entry.pattern.id}/${version.id}`));
  return new Set(keys);
}

/** The best keys and, when `marks.json` cannot be read, why (the keys are then empty). */
export async function readBestSourceKeys(root: string = galleryRoot()): Promise<{ keys: Set<string>; problem: string | null }> {
  try {
    return { keys: await bestSourceKeys(root), problem: null };
  } catch (error) {
    return { keys: new Set<string>(), problem: `marks.json: ${error instanceof Error ? error.message : String(error)}` };
  }
}

const normalised = (text: string): string => JSON.stringify(JSON.parse(text));

async function sameAsV2(entry: PatternEntry, file: string, useCase: string, v2: string): Promise<boolean> {
  try {
    const [mine, theirs] = await Promise.all([readFile(path.join(entry.dir, path.basename(file)), 'utf8'), readFile(path.join(v2, `${useCase}.project.json`), 'utf8')]);
    return normalised(mine) === normalised(theirs);
  } catch {
    return false;
  }
}

/** The player use cases whose best version is v1 (a fixture that is the use case's demo) or v2 (a file equal to its v2 project). */
export async function bestUseCaseVersions(root: string = galleryRoot(), v2: string = v2Dir()): Promise<Partial<Record<string, 'v1' | 'v2'>>> {
  const result: Partial<Record<string, 'v1' | 'v2'>> = {};
  for (const { entry, version } of await bestVersions(root)) {
    const useCase = entry.pattern.useCase;
    if (useCase === null) continue;
    if (version.fixture === useCase) result[useCase] = 'v1';
    else if (version.file !== undefined && (await sameAsV2(entry, version.file, useCase, v2))) result[useCase] = 'v2';
  }
  return result;
}
