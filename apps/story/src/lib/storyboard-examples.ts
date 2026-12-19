/** Client-safe shapes of the examples that *Start from an example* offers (read from `gallery/business`). */

export const EXAMPLE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface StoryboardExample {
  id: string;
  title: string;
  /** The folder has `words.scenes.md`: the script comes with scene lines. */
  hasScenes: boolean;
}

export interface StoryboardExampleText extends StoryboardExample {
  text: string;
}
