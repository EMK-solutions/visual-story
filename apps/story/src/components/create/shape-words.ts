import type { StoryShape } from '@/lib/story-format';

/** The shapes of a story in words, and the classes of their outline. */
export const SHAPE_WORDS: Readonly<Record<StoryShape, { title: string; use: string; outline: string }>> = {
  '16:9': { title: 'Wide 16:9', use: 'For screens and presentations', outline: 'w-12 aspect-video' },
  '9:16': { title: 'Tall 9:16', use: 'For phones', outline: 'h-12 aspect-9/16' },
};
