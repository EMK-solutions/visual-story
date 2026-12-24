import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { jsonText, readText, writeFileAtomic } from '../files';

let tmp = '';
beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'files-'));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe('writeFileAtomic', () => {
  it('writes text and bytes and leaves no temp file', async () => {
    await writeFileAtomic(path.join(tmp, 'a.json'), jsonText({ name: 'Zürich' }));
    await writeFileAtomic(path.join(tmp, 'b.bin'), new Uint8Array([0, 255, 128]));

    expect(await readText(path.join(tmp, 'a.json'))).toBe('{\n  "name": "Zürich"\n}\n');
    expect([...readFileSync(path.join(tmp, 'b.bin'))]).toEqual([0, 255, 128]);
    expect(readdirSync(tmp).sort()).toEqual(['a.json', 'b.bin']);
  });

  it('replaces a file', async () => {
    const file = path.join(tmp, 'a.txt');
    await writeFileAtomic(file, 'old');
    await writeFileAtomic(file, 'new');

    expect(await readText(file)).toBe('new');
    expect(readdirSync(tmp)).toEqual(['a.txt']);
  });
});

describe('readText', () => {
  it('is null when there is no file', async () => {
    expect(await readText(path.join(tmp, 'none.txt'))).toBeNull();
  });
});
