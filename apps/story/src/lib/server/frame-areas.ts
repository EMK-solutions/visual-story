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

/** The file of a story's words: its own words file, or the words of its gallery pattern. */
export function frameAreaWordsPath(id: FrameAreaId, root = process.cwd()): string {
  const story = FRAME_AREA_STORIES[id];
  return story.words !== undefined ? path.join(root, story.words) : path.join(root, 'gallery', story.gallery, 'words.narration.md');
}

/** The parsed `frame-areas/<id>.answer.json`. Rejects when the file is missing or not JSON. */
export async function readFrameAreaAnswer(id: FrameAreaId, root = process.cwd()): Promise<unknown> {
  const answer: unknown = JSON.parse(await readFile(path.join(frameAreasDir(root), `${id}.answer.json`), 'utf8'));
  return answer;
}

/** Reads `frame-areas/<id>.answer.json` and its words (a words file of its own, or its gallery pattern's), and assembles the story. */
export async function compileFrameAreaStory(id: FrameAreaId, root = process.cwd()): Promise<FrameAreaCompiled> {
  const answer = await readFrameAreaAnswer(id, root);
  const words = await readFile(frameAreaWordsPath(id, root), 'utf8');
  const segments = freeSegments(words);
  const { project, faults } = assembleFreeStory(answer, segments, id);
  return { project, faults, segments, answer };
}
