import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileVersion, findPatterns, versionCounts, wordsOf } from '../gallery';

const REAL_ROOT = path.join(process.cwd(), 'gallery');

describe('the real gallery', () => {
  it('has no pattern.json that cannot be read', async () => {
    const { entries, problems } = await findPatterns(REAL_ROOT);
    expect(problems).toEqual([]);
    expect(entries.length).toBeGreaterThan(0);
  });

  // Every version of the whole gallery: about 1 s alone, longer when the workspace runs all tests at once.
  it('compiles every version, says the words of the pattern, and has no picture faults in files', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    for (const entry of entries) {
      const words = await wordsOf(entry);
      for (const version of entry.pattern.versions) {
        const label = `${entry.pattern.id} ${version.id}`;
        const compiled = await compileVersion(entry, version);
        expect(compiled.ok, `${label} compiles: ${compiled.ok ? '' : compiled.issues.join('; ')}`).toBe(true);
        if (!compiled.ok) continue;
        const counts = versionCounts(compiled.project, words);
        expect(counts.wordsMatch, `${label} words`).toBe(true);
        if (version.fixture === undefined && version.faults === undefined) expect(counts.pictureFaults, `${label} picture faults`).toBe(0);
      }
    }
  }, 30_000);
});
