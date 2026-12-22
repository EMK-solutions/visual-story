import type { Element, ElementState } from '@visual-flow/story-core';

/** A sample picture of the studio: one still, written by hand in theme tones only, drawn by the player (`StyleSample`). */
export interface SampleSource {
  /** Unique; the project's id. */
  id: string;
  /** Names the picture on the sheet of samples and is the still's title. */
  title: string;
  elements: readonly Element[];
  /** A box for every element, by id. */
  states: Readonly<Record<string, ElementState>>;
}
