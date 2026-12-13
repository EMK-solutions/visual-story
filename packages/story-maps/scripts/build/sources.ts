import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** One entry of `sources.json`. */
export interface SourceFile {
  name: string;
  url: string;
  bytes: number;
  /** SHA-1 git gives the file as a blob, as listed by the repository it comes from. */
  gitBlob: string;
  licence: string;
}

export type Download = (url: string) => Promise<Uint8Array>;

export function gitBlobHash(content: Uint8Array): string {
  return createHash('sha1').update(`blob ${content.byteLength}\0`).update(content).digest('hex');
}

/** Throws when the content is not exactly the listed file. Call it before parsing. */
export function assertSource(file: SourceFile, content: Uint8Array): void {
  if (content.byteLength !== file.bytes) {
    throw new Error(`${file.name}: expected ${file.bytes} bytes, got ${content.byteLength}`);
  }
  const hash = gitBlobHash(content);
  if (hash !== file.gitBlob) {
    throw new Error(`${file.name}: expected git blob ${file.gitBlob}, got ${hash}`);
  }
}

/** Reads a source file that was fetched before, and checks it. */
export async function readSource(file: SourceFile, folder: string): Promise<Uint8Array> {
  const path = join(folder, file.name);
  if (!existsSync(path)) throw new Error(`${file.name} is missing: run "pnpm --filter @visual-flow/story-maps fetch:sources"`);
  const content = await readFile(path);
  assertSource(file, content);
  return content;
}

/** Downloads a source file unless it is there. Nothing is written unless the check passes. */
export async function fetchSource(file: SourceFile, folder: string, download: Download): Promise<'present' | 'downloaded'> {
  if (existsSync(join(folder, file.name))) {
    await readSource(file, folder);
    return 'present';
  }
  const content = await download(file.url);
  assertSource(file, content);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, file.name), content);
  return 'downloaded';
}
