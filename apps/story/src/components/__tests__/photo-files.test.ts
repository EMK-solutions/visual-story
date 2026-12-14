import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { PHOTO_FILE } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(__dirname, '../../..');
const PHOTOS = path.join(APP, 'public/photos');
const SCRIPTS = path.join(APP, 'scripts');
const MOST_BYTES = 400 * 1024;

const files = readdirSync(PHOTOS);

describe('the photos in the repository', () => {
  it.each(files)('%s has a name a script can use, a size that loads fast, and a source', (file) => {
    expect(file).toMatch(PHOTO_FILE);
    expect(statSync(path.join(PHOTOS, file)).size).toBeLessThanOrEqual(MOST_BYTES);
    const rows = readFileSync(path.join(SCRIPTS, 'photos/SOURCES.md'), 'utf8').split(/\r?\n/).filter((line) => line.startsWith(`| \`${file}\` |`));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.split('|').slice(1, -1).every((cell) => cell.trim() !== '')).toBe(true);
  });

  it('has every photo that a demo names', () => {
    const named = readdirSync(SCRIPTS)
      .filter((file) => file.endsWith('.script.json'))
      .flatMap((file) => [...readFileSync(path.join(SCRIPTS, file), 'utf8').matchAll(/"photo":\s*"([^"]*)"/g)].map(([, photo]) => photo));
    expect(named.length).toBeGreaterThan(0);
    for (const photo of named) expect(files).toContain(photo);
  });
});
