/**
 * The tables of the v3 drafts report (FA P6.2d): the newest run per story in `test-runs/v3/`, the newest judge
 * answer per pattern and version in `test-runs/gallery-judge/*` (the draft's version and `v3-hand`), and what each
 * draft and its hand answer use. Prints markdown.
 * Run: `pnpm --silent --filter @visual-flow/story exec tsx scripts/v3-report.ts`.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAnswer } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES, type FrameAreaId } from '../src/components/frame-area-demos';
import { judgeScores, v3Features, v3ReportMarkdown, type V3ReportRow } from '../src/lib/server/v3-report';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNS_DIR = join(STORY_DIR, 'test-runs', 'v3');
const JUDGE_DIR = join(STORY_DIR, 'test-runs', 'gallery-judge');
const HAND_VERSION = 'v3-hand';

interface RunFile {
  story: FrameAreaId;
  model: string;
  isAgent: boolean;
  attempts: Array<{ faults: string[] }>;
  answer: string;
  costUsd: number | null;
  gallery?: { patternId: string; versionId: string };
}

const isFrameAreaId = (id: unknown): id is FrameAreaId => typeof id === 'string' && (FRAME_AREA_IDS as readonly string[]).includes(id);
const folders = async (dir: string): Promise<string[]> => (await readdir(dir, { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

/** The newest run file of each story, by the time it was written. */
async function newestRuns(): Promise<RunFile[]> {
  const newest = new Map<FrameAreaId, { time: number; run: RunFile }>();
  for (const name of (await readdir(RUNS_DIR).catch(() => [])).filter((each) => each.endsWith('.json'))) {
    const file = join(RUNS_DIR, name);
    const run = JSON.parse(await readFile(file, 'utf8')) as RunFile;
    if (!isFrameAreaId(run.story)) continue;
    const time = (await stat(file)).mtimeMs;
    if ((newest.get(run.story)?.time ?? -1) < time) newest.set(run.story, { time, run });
  }
  return FRAME_AREA_IDS.flatMap((id) => {
    const found = newest.get(id);
    return found ? [found.run] : [];
  });
}

/** The newest judge answer of each pattern and version: `<pattern> <version>` → its judge.json. Run folders are named by their start time. */
async function newestJudges(): Promise<Map<string, unknown>> {
  const judges = new Map<string, unknown>();
  for (const run of (await folders(JUDGE_DIR)).sort()) {
    for (const pattern of await folders(join(JUDGE_DIR, run))) {
      for (const version of await folders(join(JUDGE_DIR, run, pattern))) {
        const text = await readFile(join(JUDGE_DIR, run, pattern, version, 'judge.json'), 'utf8').catch(() => null);
        if (text !== null) judges.set(`${pattern} ${version}`, JSON.parse(text) as unknown);
      }
    }
  }
  return judges;
}

/** The gallery pattern id of a story, or undefined. */
async function patternIdOf(id: FrameAreaId): Promise<string | undefined> {
  const { gallery } = FRAME_AREA_STORIES[id];
  if (gallery === undefined) return undefined;
  const pattern = JSON.parse(await readFile(join(STORY_DIR, 'gallery', gallery, 'pattern.json'), 'utf8')) as { id?: string };
  return pattern.id;
}

async function rowOf(run: RunFile, judges: ReadonlyMap<string, unknown>): Promise<V3ReportRow> {
  const patternId = run.gallery?.patternId ?? (await patternIdOf(run.story));
  const hand: unknown = JSON.parse(await readFile(join(STORY_DIR, 'frame-areas', `${run.story}.answer.json`), 'utf8'));
  const attempts = run.attempts.map((attempt) => attempt.faults.length);
  return {
    story: run.story,
    model: run.model,
    isAgent: run.isAgent,
    attempts,
    faultsLeft: attempts.at(-1) ?? 0,
    costUsd: run.costUsd,
    draft: run.gallery ? judgeScores(judges.get(`${run.gallery.patternId} ${run.gallery.versionId}`)) : null,
    hand: patternId === undefined ? null : judgeScores(judges.get(`${patternId} ${HAND_VERSION}`)),
    features: v3Features(parseAnswer(run.answer)),
    handFeatures: v3Features(hand),
  };
}

async function main(): Promise<void> {
  const [runs, judges] = await Promise.all([newestRuns(), newestJudges()]);
  const rows = await Promise.all(runs.map((run) => rowOf(run, judges)));
  process.stdout.write(v3ReportMarkdown(rows));
}

main().catch((error: unknown) => {
  process.stdout.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
