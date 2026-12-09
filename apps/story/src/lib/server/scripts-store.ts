import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Story scripts the lab can open: `apps/story/scripts/<name>.script.json`. */
const SCRIPTS_DIR = path.join(process.cwd(), 'scripts');
const SUFFIX = '.script.json';
export const SCRIPT_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export async function listScripts(): Promise<string[]> {
  try {
    const files = await readdir(SCRIPTS_DIR);
    return files.filter((file) => file.endsWith(SUFFIX)).map((file) => file.slice(0, -SUFFIX.length)).sort();
  } catch {
    return [];
  }
}

/** The file's text, or null when there is no such script. Names are checked, never joined raw. */
export async function readScript(name: string): Promise<string | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return await readFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX}`), 'utf8');
  } catch {
    return null;
  }
}

export async function writeScript(name: string, text: string): Promise<void> {
  if (!SCRIPT_NAME.test(name)) throw new Error('Invalid script name');
  await mkdir(SCRIPTS_DIR, { recursive: true });
  await writeFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX}`), text.endsWith('\n') ? text : `${text}\n`, 'utf8');
}
