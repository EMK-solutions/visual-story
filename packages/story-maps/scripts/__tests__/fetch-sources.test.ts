import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sources from '../../sources.json';
import { assertSource, fetchSource, gitBlobHash, readSource, type SourceFile } from '../build/sources';

const CONTENT = new TextEncoder().encode('hello\n');
/** What `git hash-object` says for a file with "hello" and a line feed. */
const HELLO_BLOB = 'ce013625030ba8dba906f756967f9e9ca394464a';
const FILE: SourceFile = { name: 'hello.txt', url: 'https://example.test/hello.txt', bytes: 6, gitBlob: HELLO_BLOB, licence: 'none' };

describe('source files', () => {
  let folder = '';
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'story-maps-'));
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it('hashes like git', () => {
    expect(gitBlobHash(CONTENT)).toBe(HELLO_BLOB);
  });

  it('refuses a wrong size and a wrong hash', () => {
    expect(() => assertSource(FILE, CONTENT)).not.toThrow();
    expect(() => assertSource(FILE, CONTENT.slice(1))).toThrow('expected 6 bytes, got 5');
    expect(() => assertSource(FILE, new TextEncoder().encode('jello\n'))).toThrow(HELLO_BLOB);
  });

  it('downloads a missing file once', async () => {
    const download = vi.fn(async () => CONTENT);
    expect(await fetchSource(FILE, folder, download)).toBe('downloaded');
    expect(await fetchSource(FILE, folder, download)).toBe('present');
    expect(download).toHaveBeenCalledExactlyOnceWith(FILE.url);
    expect(await readFile(join(folder, FILE.name), 'utf8')).toBe('hello\n');
  });

  it('writes nothing when the download is another file', async () => {
    await expect(fetchSource(FILE, folder, async () => new TextEncoder().encode('jello\n'))).rejects.toThrow('git blob');
    expect(existsSync(join(folder, FILE.name))).toBe(false);
  });

  it('refuses a present file that was changed, and says how to get a missing one', async () => {
    await expect(readSource(FILE, folder)).rejects.toThrow('fetch:sources');
    await writeFile(join(folder, FILE.name), 'changed');
    await expect(fetchSource(FILE, folder, async () => CONTENT)).rejects.toThrow('bytes');
  });

  it('lists every source with a fixed size and hash', () => {
    for (const file of sources) {
      expect(file.url).toMatch(/^https:\/\//);
      expect(file.bytes).toBeGreaterThan(0);
      expect(file.gitBlob).toMatch(/^[0-9a-f]{40}$/);
    }
  });
});
