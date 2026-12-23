import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Project } from '@visual-flow/story-core';

/** What the golden tests share (`estimate-golden.ts`, `timeline-golden.ts`): the stored files they read, and digests. */

/** Folders under `apps/story` whose stored projects are read (recursively). */
const PROJECT_DIRS = ['frame-areas', 'use-cases/v2', 'gallery', 'src/components/box-demos'] as const;
const SCRIPT_DIR = 'scripts';
/** Folders in them that are left out: the speaker stories came after the goldens, which record the stories made before. */
const SKIPPED_DIRS = ['frame-areas/speaker/'] as const;
const PROJECT_SUFFIX = '.project.json';
const SCRIPT_SUFFIX = '.script.json';
const DIGEST_LENGTH = 16;

export interface StoredFile<T> {
  /** The path from `apps/story`, with forward slashes. */
  file: string;
  value: T;
}

/** The result of one call, or its error message: a throw is a result too. */
export function attempt(run: () => unknown): unknown {
  try {
    return run();
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export function digest(results: unknown): string {
  return createHash('sha256').update(JSON.stringify(results)).digest('hex').slice(0, DIGEST_LENGTH);
}

/** Decimals that a steady digest reads: Node versions differ in the last digits of `Math.pow` and `Math.cos`. */
const STEADY_DECIMALS = 8;
const LONG_NUMBER = /-?\d+\.\d+(?:e[-+]?\d+)?/g;
/** A number to `STEADY_DECIMALS`, never `-0`. */
const steady = (value: number): number => Number(value.toFixed(STEADY_DECIMALS)) + 0;

/** The digest of positions and markup, the same on every Node version: each number, also inside a text, to eight decimals. */
export const steadyDigest = (results: unknown): string =>
  digest(
    JSON.parse(
      JSON.stringify(results, (_, value: unknown) => {
        if (typeof value === 'number') return steady(value);
        return typeof value === 'string' ? value.replace(LONG_NUMBER, (text) => String(steady(Number(text)))) : value;
      }) ?? 'null',
    ),
  );

/** The lines of a golden file: sorted, each ending in a newline. */
export const goldenText = (lines: readonly string[]): string => `${[...lines].sort().join('\n')}\n`;

/** Paths from `storyDir`, with forward slashes, of the files under `dir` whose names end in `suffix`. */
async function filesIn(storyDir: string, dir: string, suffix: string, recursive: boolean): Promise<string[]> {
  const names = await readdir(path.join(storyDir, dir), { recursive });
  const files = names.filter((name) => name.endsWith(suffix)).map((name) => `${dir}/${name.split(path.sep).join('/')}`);
  return files.filter((file) => !SKIPPED_DIRS.some((skipped) => file.startsWith(skipped)));
}

async function readJson(storyDir: string, file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(storyDir, file), 'utf8'));
}

/** Every stored project under `storyDir` (`apps/story`), one at a time. */
export async function* storedProjects(storyDir: string): AsyncGenerator<StoredFile<Project>> {
  for (const dir of PROJECT_DIRS) {
    for (const file of await filesIn(storyDir, dir, PROJECT_SUFFIX, true)) {
      yield { file, value: (await readJson(storyDir, file)) as Project };
    }
  }
}

/** Every story script under `storyDir` (`apps/story`), one at a time. */
export async function* storedScripts(storyDir: string): AsyncGenerator<StoredFile<unknown>> {
  for (const file of await filesIn(storyDir, SCRIPT_DIR, SCRIPT_SUFFIX, false)) yield { file, value: await readJson(storyDir, file) };
}
