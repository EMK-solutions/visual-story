import { fetchIfThere } from './lab-api';
import type { TestRun } from './test-runs';

/**
 * Where the author's script of the story on screen is: in the files of a story, or in a test run.
 * Kept apart from the name of the story, as an opened run and the revision of a demo have none.
 */
export type ScriptSource = { kind: 'file'; name: string } | { kind: 'run'; text: string };

/** The script that a run was drafted from; null for a run from a description. */
export const scriptOfRun = (run: TestRun | null): ScriptSource | null => (run?.narration ? { kind: 'run', text: run.brief } : null);

/** The script to save with a story under the name `target`, or null when there is none, or it is there already. */
export async function wordsToCopy(source: ScriptSource | null, target: string): Promise<string | null> {
  if (source === null) return null;
  if (source.kind === 'run') return source.text;
  return source.name === target ? null : fetchIfThere(source.name, 'narration');
}
