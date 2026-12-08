import { parseProject } from '../load';
import type { Project } from '../types';
import document from './projects/beyond-slides.json';

/**
 * "Beyond slides": four scenes on one canvas, about what VisualStory does that
 * slides cannot. The story is plain JSON, the same document an authoring agent
 * writes, and it goes through the same validation.
 */
export function beyondSlidesStory(): Project {
  return parseProject(document);
}
