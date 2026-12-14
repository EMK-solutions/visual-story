import { saveScript } from './lab-api';
import type { StoryReview } from './review';

/** The texts of a story whose pictures come from a spec. */
export interface StoryFiles {
  /** The script the author wrote. Left out: the saved one stays. */
  narration?: string;
  spec: string;
  /** The compiled script, as JSON. */
  script: string;
  review: StoryReview;
}

/** Saves a story under one name, one file after the other. The first one that fails ends it with the error of the route. */
export async function saveStoryFiles(name: string, { narration, spec, script, review }: StoryFiles): Promise<void> {
  if (narration !== undefined) await saveScript(name, narration, 'narration');
  await saveScript(name, spec, 'spec');
  await saveScript(name, script, 'script');
  await saveScript(name, JSON.stringify(review, null, 2), 'review');
}
