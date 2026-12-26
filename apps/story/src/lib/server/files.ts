import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

/** What the stores that keep their data as files share. */

const HELD_WAITS_MS = [30, 100, 250];

export const hasCode = (error: unknown, ...codes: string[]): boolean => error instanceof Error && 'code' in error && typeof error.code === 'string' && codes.includes(error.code);

/** On Windows a virus scanner can hold a file for a moment, so the change is tried again. */
async function patiently(act: () => Promise<void>): Promise<void> {
  for (const wait of HELD_WAITS_MS) {
    try {
      return await act();
    } catch (error) {
      if (!hasCode(error, 'EPERM', 'EBUSY')) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  await act();
}

export const renameFile = (from: string, to: string): Promise<void> => patiently(() => rename(from, to));

/** Deletes a file; one that is not there is fine. */
export const removeFile = (file: string): Promise<void> => patiently(() => rm(file, { force: true }));

/** Writes to a temp file, then renames it over the old one, so a crash never leaves half a file. */
export async function writeFileAtomic(file: string, data: string | Uint8Array): Promise<void> {
  const draft = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(draft, data, 'utf8');
    await renameFile(draft, file);
  } finally {
    await rm(draft, { force: true }).catch(() => undefined);
  }
}

export const jsonText = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** The text of a file, or null when there is none. */
export async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return null;
    throw error;
  }
}
