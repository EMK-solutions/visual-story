/**
 * Writes the records of what the spec v3 versions of the gallery were made from, for versions filed before the
 * runner kept them: `<version>.input.json` and `<version>.prompt.json` beside the version, named in `pattern.json`.
 *
 * - A model draft (`v3-<model>`) is read from its run file in `test-runs/v3/` (named in its `source`); its prompt is
 *   asked again of `/api/v3-agent` (mode `prompt`, no model call) and kept only when its guide version is the run's.
 * - A hand-written version (`v3-hand`, a `fa-…` fixture) gets a record of its words.
 * Existing files are never overwritten. A version without its run file is reported and left alone.
 *
 * Run (with the story app's dev server up): `pnpm --silent --filter @visual-flow/story exec tsx scripts/gallery-inputs.ts [--host <url>]`.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SceneNote } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, type FrameAreaId } from '../src/components/frame-area-demos';
import { handInput, inputFiles, v3Input } from '../src/lib/server/generation-input';
import { v3ModelName, v3Words } from '../src/lib/server/v3-run';
import { parseFlags, postJson, writeNew } from './run-http';

const STORY_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GALLERY = join(STORY_DIR, 'gallery');
const RUN = /test-runs\/v3\/([\w.-]+\.json)/;
/** `…-2026-12-17T17-37-36.598Z.json` → `2026-12-17T17:37:36.598Z`. */
const RUN_TIME = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2}(?:\.\d+)?Z)\.json$/;

interface Version {
  id: string;
  fixture?: string;
  source?: string;
  faults?: number;
  input?: string;
  prompt?: string;
}

interface Run {
  segments: string[];
  scenes: SceneNote[];
  style?: string;
  pace: string;
  guideVersion: string;
  provider: string;
  model: string;
  isAgent: boolean;
  attempts: unknown[];
  costUsd: number | null;
  seconds: number;
}

async function patternFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.filter((entry) => entry.isDirectory()).map((entry) => patternFiles(join(dir, entry.name))));
  return [...(entries.some((entry) => entry.name === 'pattern.json') ? [join(dir, 'pattern.json')] : []), ...nested.flat()];
}

const isFrameAreaId = (id: string): id is FrameAreaId => (FRAME_AREA_IDS as readonly string[]).includes(id);

/** The records of one version, written beside it; the names to set in `pattern.json`. */
async function recordsOf(dir: string, version: Version, host: URL): Promise<{ input?: string; prompt?: string; note: string }> {
  const names = inputFiles(version.id);
  if (version.fixture !== undefined && isFrameAreaId(version.fixture)) {
    const { segments } = await v3Words(version.fixture, STORY_DIR);
    const input = handInput('v3', segments, 'Written by hand from the same words (frame areas P4 and P5), as the reference for the model drafts.');
    return { ...((await writeNew(join(dir, names.input), `${JSON.stringify(input, null, 2)}\n`)) ? { input: names.input } : {}), note: 'hand' };
  }
  const runName = RUN.exec(version.source ?? '')?.[1];
  if (runName === undefined) return { note: 'no run named in its source' };
  const run = JSON.parse(await readFile(join(STORY_DIR, 'test-runs', 'v3', runName), 'utf8').catch(() => 'null')) as Run | null;
  if (run === null) return { note: `run file test-runs/v3/${runName} is not here` };
  const time = RUN_TIME.exec(runName);
  const input = v3Input({
    segments: run.segments,
    scenes: run.scenes,
    ...(run.style ? { style: run.style } : {}),
    guide: { pace: run.pace },
    guideVersion: run.guideVersion,
    provider: run.provider,
    model: { id: run.model, label: v3ModelName(run.model).label },
    isAgent: run.isAgent,
    attempts: run.attempts.length,
    faults: version.faults ?? 0,
    costUsd: run.costUsd,
    seconds: run.seconds,
    at: time ? `${time[1]}T${time[2]}:${time[3]}:${time[4]}` : '',
    runFile: `test-runs/v3/${runName}`,
  });
  const kept: { input?: string; prompt?: string } = {};
  if (await writeNew(join(dir, names.input), `${JSON.stringify(input, null, 2)}\n`)) kept.input = names.input;
  const body = { segments: run.segments, guide: { pace: run.pace }, ...(run.scenes.length > 0 ? { scenes: run.scenes } : {}), ...(run.style ? { style: run.style } : {}), mode: 'prompt' };
  const { status, data } = await postJson<{ error?: string; system?: string; user?: string; guideVersion?: string }>(host, '/api/v3-agent', body);
  if (status !== 200 || data.system === undefined || data.user === undefined) return { ...kept, note: `no prompt: the server answered ${status}` };
  if (data.guideVersion !== run.guideVersion) return { ...kept, note: `no prompt: the guide is now ${data.guideVersion ?? '?'}, the run read ${run.guideVersion}` };
  const prompt = { guideVersion: data.guideVersion, system: data.system, user: data.user };
  if (await writeNew(join(dir, names.prompt), `${JSON.stringify(prompt, null, 2)}\n`)) kept.prompt = names.prompt;
  return { ...kept, note: 'model' };
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2), []);
  const host = new URL(flags.values.get('host') ?? 'http://localhost:3001');
  for (const file of await patternFiles(GALLERY)) {
    const pattern = JSON.parse(await readFile(file, 'utf8')) as { id: string; versions: Version[] };
    let changed = false;
    const versions: Version[] = [];
    for (const version of pattern.versions) {
      if (!version.id.startsWith('v3-') || (version.input !== undefined && version.prompt !== undefined)) {
        versions.push(version);
        continue;
      }
      const { note, ...names } = await recordsOf(dirname(file), version, host);
      console.log(`${pattern.id} ${version.id}: ${note}${names.input ? ', input' : ''}${names.prompt ? ', prompt' : ''}`);
      changed ||= Object.keys(names).length > 0;
      versions.push({ ...version, ...names });
    }
    if (changed) await writeFile(file, `${JSON.stringify({ ...pattern, versions }, null, 2)}\n`, 'utf8');
  }
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.log(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
