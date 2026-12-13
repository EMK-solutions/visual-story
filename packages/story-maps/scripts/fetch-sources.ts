/**
 * Downloads the files of `sources.json` into `sources/` (ignored by git).
 * Usage: pnpm --filter @visual-flow/story-maps fetch:sources
 */
import { fileURLToPath } from 'node:url';
import sources from '../sources.json';
import { fetchSource } from './build/sources';

async function download(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function main(): Promise<void> {
  const folder = fileURLToPath(new URL('../sources', import.meta.url));
  for (const file of sources) {
    const result = await fetchSource(file, folder, download);
    process.stdout.write(`${file.name}: ${result}, size and hash are right\n`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`ERROR: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
