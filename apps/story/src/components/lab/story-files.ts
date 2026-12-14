import { fetchIfThere, fetchScript, saveScript } from './lab-api';
import { parseReview, type StoryReview } from './review';
import { checkSpecText } from './SpecPanel';
import { latestPictures, specAttempt, type ScriptAttempt, type TestRun } from './test-runs';
import type { ArchivedRun, TestRunsState } from './use-test-runs';

/** The texts of a story whose pictures come from a spec. */
export interface StoryFiles {
  /** The script the author wrote. Left out: the saved one stays. */
  narration?: string;
  spec: string;
  /** The compiled script, as JSON. */
  script: string;
  review: StoryReview;
}

/** Reads a saved story. Any file that can't be read ends it: without its script, for example, its words would not be kept. */
export async function readStory(name: string) {
  const [script, outline, spec, review, narration] = await Promise.all([
    fetchScript(name),
    fetchIfThere(name, 'outline'),
    fetchIfThere(name, 'spec'),
    fetchIfThere(name, 'review'),
    fetchIfThere(name, 'narration'),
  ]);
  return { script, outline: outline ?? '', spec: spec ?? '', review: parseReview(review), narration };
}

/** Saves a story under one name, one file after the other. The first one that fails ends it with the error of the route. */
export async function saveStoryFiles(name: string, { narration, spec, script, review }: StoryFiles): Promise<void> {
  if (narration !== undefined) await saveScript(name, narration, 'narration');
  await saveScript(name, spec, 'spec');
  await saveScript(name, script, 'script');
  await saveScript(name, JSON.stringify(review, null, 2), 'review');
}

function parsed(script: string): unknown {
  try {
    return JSON.parse(script);
  } catch {
    return script;
  }
}

/**
 * The saved version of a story that has a script, as a test run: opened, it shows the story as it was.
 * `shownSpec` is the spec on screen; one that was changed and not saved is kept too.
 * Throws when a file can't be read: the story must then not be replaced.
 */
export async function savedVersion(name: string, shownSpec: string, at: Date): Promise<ArchivedRun> {
  const [script, savedSpec, review, narration] = await Promise.all([fetchScript(name), fetchIfThere(name, 'spec'), fetchIfThere(name, 'review'), fetchIfThere(name, 'narration')]);
  const spec = savedSpec ?? shownSpec;
  const shown = checkSpecText(shownSpec);
  const unsaved: ScriptAttempt[] = shownSpec.trim() !== spec.trim() && shown.ok === true ? [specAttempt(at, shownSpec, spec, shown.script)] : [];
  return {
    archived: true,
    brief: narration ?? '',
    kind: 'spec',
    narration: { name, seconds: null },
    outline: { at: at.toISOString(), ok: true, text: spec, issues: [] },
    // The last one is shown when the run is opened.
    scripts: [...unsaved, specAttempt(at, spec, spec, parsed(script))],
    review: parseReview(review),
  };
}

/** Is the saved version (of `savedVersion`) the latest one of the run? Then the run shows it when it is opened, until a newer one comes. */
export function holdsVersion(run: Pick<TestRun, 'scripts'>, version: Pick<TestRun, 'scripts'>): boolean {
  const [latest, saved] = [latestPictures(run), latestPictures(version)];
  return latest !== null && saved !== null && latest.outline.trim() === saved.outline.trim() && JSON.stringify(latest.script) === JSON.stringify(saved.script);
}

/**
 * Saves a revision in the place of the saved story. The files as they are on disk become a test run first, unless the run
 * of the story has them as its latest version, and that run was written. Answers whether they did. `before` is the spec on screen.
 */
export async function replaceStory(name: string, files: StoryFiles, run: TestRun | null, before: string, runs: Pick<TestRunsState, 'archive' | 'isWritten'>): Promise<boolean> {
  const version = await savedVersion(name, before, new Date());
  const isInRun = run !== null && holdsVersion(run, version) && (await runs.isWritten(run.id));
  if (!isInRun) await runs.archive(version);
  await saveStoryFiles(name, files);
  return !isInRun;
}
