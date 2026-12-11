import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Lab files in `apps/story/scripts/`, one name per story:
 * `<name>.script.json` (the script), `<name>.outline.md` (the outline it was
 * written from), `<name>.spec.md` (the storyboard spec it was compiled from)
 * and `<name>.review.json` (storyboard approvals per key snapshot).
 */
const SCRIPTS_DIR = path.join(process.cwd(), 'scripts');
export const SCRIPT_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const LAB_FILE_KINDS = ['script', 'outline', 'spec', 'review'] as const;
export type LabFileKind = (typeof LAB_FILE_KINDS)[number];

const SUFFIX: Record<LabFileKind, string> = {
  script: '.script.json',
  outline: '.outline.md',
  spec: '.spec.md',
  review: '.review.json',
};

export function isLabFileKind(value: string | null): value is LabFileKind {
  return value !== null && (LAB_FILE_KINDS as readonly string[]).includes(value);
}

export async function listScripts(kind: LabFileKind = 'script'): Promise<string[]> {
  const suffix = SUFFIX[kind];
  try {
    const files = await readdir(SCRIPTS_DIR);
    return files.filter((file) => file.endsWith(suffix)).map((file) => file.slice(0, -suffix.length)).sort();
  } catch {
    return [];
  }
}

/** The file's text, or null when there is no such file. Names are checked, never joined raw. */
export async function readScript(name: string, kind: LabFileKind = 'script'): Promise<string | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return await readFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX[kind]}`), 'utf8');
  } catch {
    return null;
  }
}

export async function writeScript(name: string, text: string, kind: LabFileKind = 'script'): Promise<void> {
  if (!SCRIPT_NAME.test(name)) throw new Error('Invalid script name');
  await mkdir(SCRIPTS_DIR, { recursive: true });
  await writeFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX[kind]}`), text.endsWith('\n') ? text : `${text}\n`, 'utf8');
}
