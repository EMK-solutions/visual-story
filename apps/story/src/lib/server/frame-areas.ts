import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { assembleFreeStory, freeSegments, type FreeSegment, type Project } from '@visual-flow/story-core';
import { FRAME_AREA_STORIES, type FrameAreaId } from '@/components/frame-area-demos';

/** The folder of the hand-written v3 answers and their compiled projects (FA P4). */
export const frameAreasDir = (root = process.cwd()): string => path.join(root, 'frame-areas');

export interface FrameAreaCompiled {
  project: Project | null;
  faults: string[];
  segments: FreeSegment[];
  answer: unknown;
}

/** Reads `frame-areas/<id>.answer.json` and the words of its gallery pattern, and assembles the story. */
export async function compileFrameAreaStory(id: FrameAreaId, root = process.cwd()): Promise<FrameAreaCompiled> {
  const answer: unknown = JSON.parse(await readFile(path.join(frameAreasDir(root), `${id}.answer.json`), 'utf8'));
  const words = await readFile(path.join(root, 'gallery', FRAME_AREA_STORIES[id].gallery, 'words.narration.md'), 'utf8');
  const segments = freeSegments(words);
  const { project, faults } = assembleFreeStory(answer, segments, id);
  return { project, faults, segments, answer };
}
