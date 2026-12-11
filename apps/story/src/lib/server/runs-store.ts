import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * The lab's test log: `apps/story/test-runs/<set>/<run id>.json`, one file per
 * Describe run (brief, outline, scripts, review, feedback). Git-ignored. Kept on
 * disk rather than in the browser so runs can be read and analysed in bulk.
 */
const RUNS_DIR = path.join(process.cwd(), 'test-runs');
export const RUN_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export async function listSets(): Promise<string[]> {
  try {
    const entries = await readdir(RUNS_DIR, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && RUN_NAME.test(entry.name)).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
}

/** Every run of a set, parsed, oldest first. Unreadable files are skipped. */
export async function listRuns(set: string): Promise<unknown[]> {
  if (!RUN_NAME.test(set)) return [];
  const dir = path.join(RUNS_DIR, set);
  let files: string[];
  try {
    files = (await readdir(dir)).filter((file) => file.endsWith('.json')).sort();
  } catch {
    return [];
  }
  const runs = await Promise.all(
    files.map(async (file) => {
      try {
        return JSON.parse(await readFile(path.join(dir, file), 'utf8')) as unknown;
      } catch {
        return null;
      }
    }),
  );
  return runs.filter((run) => run !== null);
}

export async function writeRun(set: string, id: string, run: unknown): Promise<void> {
  if (!RUN_NAME.test(set) || !RUN_NAME.test(id)) throw new Error('Invalid set or run name');
  const dir = path.join(RUNS_DIR, set);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${id}.json`), `${JSON.stringify(run, null, 2)}\n`, 'utf8');
}
