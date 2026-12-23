import { layoutOfVersion, type StoryFormat, type StoryShape } from '@/lib/story-format';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { SceneChangeKind } from '@/lib/version-scenes';

/** What is not as the key frames of a version were made, in the author's words. Pure. */

export interface ShapeChange {
  from: StoryShape;
  to: StoryShape;
}

/** From the shape of a version's key frames to that of the story now; null: it is the same. */
export function shapeChangeOf(version: StoryboardVersion, { shape }: StoryFormat): ShapeChange | null {
  const from = layoutOfVersion(version).shape;
  return from === shape ? null : { from, to: shape };
}

/** How a scene of *Create* stands. The shape first: every scene has that change, whatever else is new in it. */
export function changeWords(changes: readonly SceneChangeKind[]): string {
  if (changes.includes('shape')) return 'Shape changed';
  return isLayoutOnly(changes) ? 'Layout changed' : 'Script changed';
}

/** The words and the description are as they were. */
export const isLayoutOnly = (changes: readonly SceneChangeKind[]): boolean => changes.length > 0 && changes.every((kind) => kind === 'layout');
