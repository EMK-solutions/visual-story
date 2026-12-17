import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { mainAppDir } from './voice-dir';

/**
 * Model keys for an app that runs from another worktree (FA P6.2a, H9). Keys live in the main checkout's
 * `apps/story/.env.local`, which is not in git, so a worktree has none. Nothing is copied: the server reads
 * that file once at its start (`src/instrumentation.ts`) for the names it does not have yet.
 */

type Env = Readonly<Record<string, string | undefined>>;

const ENV_FILE = '.env.local';

/** The env file a worktree's app reads keys from (H9): `STORY_ENV_FILE` when set; else the main checkout's `<app>/.env.local` when `appDir` is in another worktree and has no `.env.local` of its own; else null. */
export function sharedEnvFile(appDir: string, env: Env = process.env): string | null {
  const named = env.STORY_ENV_FILE?.trim();
  if (named) return path.resolve(appDir, named);
  if (existsSync(path.join(appDir, ENV_FILE))) return null;
  const main = mainAppDir(appDir);
  return main === null ? null : path.join(main, ENV_FILE);
}

/** Reads that file (`util.parseEnv`) and sets the names `env` does not have yet. Returns the names it set (never the values). */
export function loadSharedEnv(appDir: string, env: Record<string, string | undefined> = process.env): string[] {
  const file = sharedEnvFile(appDir, env);
  if (file === null) return [];
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  const values = parseEnv(text);
  const added = Object.keys(values).filter((name) => env[name] === undefined);
  for (const name of added) env[name] = values[name];
  return added;
}
