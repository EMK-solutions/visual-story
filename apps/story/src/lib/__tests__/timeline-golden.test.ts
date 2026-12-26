import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FRAME_AREA_STORIES } from '@/components/frame-area-demos';
import { timelineGolden } from './timeline-golden';

const STORY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const STORED_PROJECTS = 132;
const STORED_SCRIPTS = 57;
const TIMEOUT_MS = 120_000;

describe('timeline golden record', () => {
  it(
    'keeps the playback and the faults of every stored story unchanged',
    async () => {
      const text = await timelineGolden(STORY_DIR);
      const countOf = (part: string): number => text.split('\n').filter((line) => line.split(' ')[0]?.includes(part)).length;
      expect(countOf('.project.json')).toBeGreaterThanOrEqual(STORED_PROJECTS);
      expect(countOf('.script.json')).toBeGreaterThanOrEqual(STORED_SCRIPTS);
      expect(countOf('answer:')).toBe(Object.keys(FRAME_AREA_STORIES).length);
      // Change this file only when playback is meant to differ.
      await expect(text).toMatchFileSnapshot('./__snapshots__/timeline-golden.txt');
    },
    TIMEOUT_MS,
  );
});
