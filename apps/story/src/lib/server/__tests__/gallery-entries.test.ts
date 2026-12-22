import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_STORIES, type FixtureId } from '@/components/demo-stories';
import { patternSection } from '../../gallery-sections';
import { listedVersions, placeOf } from '@/components/story-sections';
import { compileVersion, findPatterns, versionCounts, wordsOf } from '../gallery';

const REAL_ROOT = path.join(process.cwd(), 'gallery');

// Every test reads the whole gallery from disk: quick alone, over the default 5 s when the workspace runs all tests at once.
describe('the real gallery', { timeout: 30_000 }, () => {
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

  it('gives a use case pattern a v1 only where the player lists it, built from its own demo', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    for (const { pattern } of entries) {
      const v1 = pattern.versions.find((version) => version.id === 'v1');
      if (!v1) continue;
      const { id, useCase } = pattern;
      expect(useCase !== null && useCase in DEMO_STORIES, `${id} names a story of the player`).toBe(true);
      expect(v1.fixture, `${id} v1 is built from its use case`).toBe(useCase);
      expect(listedVersions(useCase as FixtureId), `${id} v1 is listed in the player`).toContain('v1');
    }
  });

  it('has no pattern say that v1 is the player story without having a v1', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    for (const { pattern } of entries) {
      if (/v1 is the story of the player today/.test(pattern.about ?? '')) {
        expect(pattern.versions.some((version) => version.id === 'v1'), pattern.id).toBe(true);
      }
    }
  });

  it('has the v1 of AI Media Library and Departments, as the player shows it in Storyboards from scene descriptions', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    for (const [id, fixture] of [['GAL-UC-01', 'c01-media-library'], ['GAL-UC-02', 'c02-departments-org']] as const) {
      const entry = entries.find((one) => one.pattern.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.pattern.versions.find((version) => version.id === 'v1')?.fixture, `${id} v1`).toBe(fixture);
      expect(placeOf(fixture, 'v1')?.section.id).toBe('from-scenes');
      expect(entry?.pattern.about ?? '').not.toMatch(/left the player/);
    }
  });

  it('gives every pattern a section by a rule, not the fallback', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    for (const { pattern } of entries) {
      expect(patternSection(pattern).known, `${pattern.id} group "${pattern.group}": add it to GALLERY_GROUP_SECTIONS or set "section" in pattern.json`).toBe(true);
    }
  });

  it('puts a pattern in Storyboards from scene descriptions exactly when its folder has words.scenes.md', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    for (const entry of entries) {
      expect(existsSync(path.join(entry.dir, 'words.scenes.md')), entry.pattern.id).toBe(patternSection(entry.pattern).section === 'from-scenes');
    }
  });

  it('puts the known patterns in their sections', async () => {
    const { entries } = await findPatterns(REAL_ROOT);
    const expected: Record<string, string> = {
      'GAL-BIZ-16': 'from-scenes',
      'GAL-BIZ-01': 'from-speech',
      'GAL-UC-01': 'from-speech',
      'GAL-UCL-05': 'from-speech',
      'GAL-CIN-01': 'combined',
      'GAL-DATA-02': 'patterns',
      'GAL-STRUCT-01': 'patterns',
    };
    for (const [id, section] of Object.entries(expected)) {
      const entry = entries.find((one) => one.pattern.id === id);
      expect(entry, id).toBeDefined();
      expect(entry && patternSection(entry.pattern).section, id).toBe(section);
    }
  });
});
