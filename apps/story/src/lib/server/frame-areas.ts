import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { assembleFreeStory, freeSegments, withThemePreset, type FreeSegment, type Project } from '@visual-flow/story-core';
import { FRAME_AREA_STORIES, type FrameAreaId } from '@/components/frame-area-demos';
import { SPEAKER_STORIES, isSpeakerId, type HandAnswerId, type SpeakerId } from '@/components/speaker-demos';

/** The folder of the hand-written v3 answers and their compiled projects (FA P4). */
export const frameAreasDir = (root = process.cwd()): string => path.join(root, 'frame-areas');

/** The folder of a hand-written story: the speaker stories have one of their own (RS P2). */
export const handStoryDir = (id: HandAnswerId, root = process.cwd()): string => (isSpeakerId(id) ? path.join(frameAreasDir(root), 'speaker') : frameAreasDir(root));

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

/** The parsed `<id>.answer.json` of a hand-written story. Rejects when the file is missing or not JSON. */
export async function readFrameAreaAnswer(id: HandAnswerId, root = process.cwd()): Promise<unknown> {
  const answer: unknown = JSON.parse(await readFile(path.join(handStoryDir(id, root), `${id}.answer.json`), 'utf8'));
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

/** Reads `frame-areas/speaker/<id>.answer.json` and its words beside it, and assembles the story in its shape and theme. */
export async function compileSpeakerStory(id: SpeakerId, root = process.cwd()): Promise<FrameAreaCompiled> {
  const answer = await readFrameAreaAnswer(id, root);
  const segments = freeSegments(await readFile(path.join(handStoryDir(id, root), `${id}.narration.md`), 'utf8'));
  const { frame, theme } = SPEAKER_STORIES[id];
  const { project, faults } = assembleFreeStory(answer, segments, id, { frame, theme });
  return { project: project && withThemePreset(project, theme), faults, segments, answer };
}

/** Any story whose answer is kept by hand. */
export const compileHandStory = (id: HandAnswerId, root = process.cwd()): Promise<FrameAreaCompiled> => (isSpeakerId(id) ? compileSpeakerStory(id, root) : compileFrameAreaStory(id, root));
