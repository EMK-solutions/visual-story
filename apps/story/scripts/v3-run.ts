/**
 * The v3 runs of `mixed-run --format v3` (FA P6.2c): a spec v3 story for the words of a frame-area story,
 * written by a model through `/api/v3-agent`, or by an agent whose answers are files.
 *
 *   mixed-run <fa id> --format v3 [--provider <id>] [--model <id>] [--host <url>] [--pace <pace>] [--gallery] [--keep-faults]
 *   mixed-run <fa id> --format v3 --prompt <dir> [--host <url>]
 *   mixed-run <fa id> --format v3 --answers <dir> --model <id> [--host <url>] [--gallery] [--keep-faults]
 *
 * `--prompt` writes `<dir>/<id>/prompt.system.md`, `prompt.user.md`, `prompt.json` and `agent-prompt.md`, never over
 * an existing file. `--answers` checks `<dir>/<id>/answer-1.txt`, `answer-2.txt`, …; when the last one has faults and
 * a round is left, it writes `retry-<n>.md`, the note to send the agent, and exits with 2. A finished run writes
 * `test-runs/v3/<id>-<pace>-<model>[-agent]-<time>.json`, the answer of the round that built the project to `frame-areas/drafts/<id>.<model>.answer.json`
 * and, with `--gallery`, a version of the story's gallery pattern (`--keep-faults`: also with faults left); both come from the round that built the project, and when no round did, neither is written.
 *
 * `--mode key-frames` (SB P3.6) asks `/api/storyboard-agent` for a storyboard instead, on the same three paths
 * (`… --mode key-frames [--provider …] [--model …] [--pace …]`, `--prompt <dir>`, `--answers <dir> --model <id>`, also with `--set`).
 * Its run file is `test-runs/v3/<id>-<pace>-<model>[-agent]-key-frames-<time>.json`, with `mode` and the storyboard's `sheet`;
 * no draft answer and no gallery version are written. `prompt.json` records the mode, and `--answers` stops when it is
 * not the run's. Another `--mode`, or `--gallery` or `--keep-faults` with `key-frames`, is an error before any request.
 *
 * `--shape 16:9|9:16` and `--layout <word>[,<word>…]` (RS P4.6), on every path of both modes: the shape of the story and
 * where a speaker is seen, one word for the whole story or one per scene of the author. Words: `content`, `speaker`,
 * `beside-left`, `beside-right` (16:9; `-70` after one: the animation has 70%), `stacked-top`, `stacked-bottom` (9:16;
 * `-60`), `over-left`, `over-right`. The run file and `prompt.json` keep the `layout`, the run file's name says it before
 * the time (`…-9x16-stacked-bottom+content-<time>.json`), and `--answers` needs the flags of its prompt. A run with a
 * layout writes no draft answer, and `--gallery` with one is an error before any request.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAnswer } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, type FrameAreaId } from '../src/components/frame-area-demos';
import {
  agentAnswerFiles,
  agentPrompt,
  builtRound,
  draftAnswerName,
  layoutKey,
  runLayout,
  samePromptLayout,
  samePromptMode,
  sameWords,
  v3ModelName,
  v3RunFileName,
  V3_RUN_MODES,
  v3Version,
  v3Words,
  type StoredWords,
  type V3RunMode,
  type V3Words,
} from '../src/lib/server/v3-run';
import { inputFiles, v3Input } from '../src/lib/server/generation-input';
import type { StoryLayout } from '../src/lib/story-format';
import { parseFlags, postJson, writeNew } from './run-http';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNS_DIR = join(STORY_DIR, 'test-runs', 'v3');
const DRAFTS_DIR = join(STORY_DIR, 'frame-areas', 'drafts');
const PACES = ['calm', 'lively', 'by-content'];
const PROVIDERS = ['anthropic', 'openai', 'google', 'ollama'];
const DEFAULT_PACE = 'by-content';

type Flags = ReturnType<typeof parseFlags>;

interface Attempt {
  seconds: number;
  answerChars: number;
  faults: string[];
}

interface V3Answer {
  ok?: boolean;
  done?: boolean;
  error?: string;
  guideVersion?: string;
  attempts?: Attempt[];
  project?: unknown;
  /** The round (from 1) that built `project`, and its answer; null when no round built one. */
  projectAttempt?: number | null;
  projectAnswer?: string;
  answer?: unknown;
  provider?: string;
  model?: string;
  usage?: unknown;
  costUsd?: number | null;
  seconds?: number;
  next?: string;
  system?: string;
  user?: string;
  /** Key-frames mode: the storyboard sheet of the round that built the project. */
  sheet?: unknown;
}

interface RunContext {
  id: FrameAreaId;
  words: V3Words;
  pace: string;
  host: URL;
  flags: Flags;
  /** Absent: the v3 story. */
  mode?: V3RunMode;
  /** Absent: 16:9 without a speaker. */
  layout?: StoryLayout;
}

const isFrameAreaId = (id: string): id is FrameAreaId => (FRAME_AREA_IDS as readonly string[]).includes(id);

function summary(data: V3Answer): string {
  const attempts = data.attempts ?? [];
  const faults = attempts.map((attempt) => attempt.faults.length).join(', ');
  return `${data.ok ? 'ok' : 'FAULTS'} · attempts ${attempts.length} · faults per attempt ${faults} · ${data.seconds ?? '?'} s · cost ${data.costUsd ?? 'unknown'} USD`;
}

/** The request fields every mode sends. */
function baseRequest({ words, pace, layout }: RunContext): Record<string, unknown> {
  return { segments: words.segments, guide: { pace }, ...(words.scenes.length > 0 ? { scenes: words.scenes } : {}), ...(words.style ? { style: words.style } : {}), ...(layout ? { layout } : {}) };
}

type AgentRun = 'model' | 'prompt' | 'answers';

/** The route and the body of one request: the v3 story through `/api/v3-agent`, a storyboard through `/api/storyboard-agent`. */
function requestOf(context: RunContext, run: AgentRun, extra: Record<string, unknown> = {}): { route: string; body: Record<string, unknown> } {
  if (context.mode === 'key-frames') return { route: '/api/storyboard-agent', body: { ...baseRequest(context), mode: context.mode, run, ...extra } };
  return { route: '/api/v3-agent', body: { ...baseRequest(context), mode: run, ...extra } };
}

/** One request of the run, to the route of its mode. */
const post = (context: RunContext, run: AgentRun, extra?: Record<string, unknown>) => {
  const { route, body } = requestOf(context, run, extra);
  return postJson<V3Answer>(context.host, route, body);
};

/** `--mode`: absent (the v3 story) or one of `V3_RUN_MODES`; key frames keep no gallery version. */
function runMode(flags: Flags): V3RunMode | undefined {
  const mode = flags.values.get('mode');
  if (mode === undefined) return undefined;
  const known = V3_RUN_MODES.find((each) => each === mode);
  if (known === undefined) throw new Error(`Unknown mode "${mode}": the only one is ${V3_RUN_MODES.join(', ')}`);
  if (flags.on.has('gallery') || flags.on.has('keep-faults')) throw new Error('--mode key-frames keeps no gallery version: not with --gallery or --keep-faults');
  return known;
}

/** What a run of one v3 story needs, read and checked without a request. */
async function contextOf(id: string, flags: Flags): Promise<RunContext> {
  if (!isFrameAreaId(id)) throw new Error(`Unknown frame-area story "${id}": ${FRAME_AREA_IDS.join(', ')}`);
  const mode = runMode(flags);
  const pace = flags.values.get('pace') ?? DEFAULT_PACE;
  if (!PACES.includes(pace)) throw new Error(`Unknown pace "${pace}": ${PACES.join(', ')}`);
  const host = new URL(flags.values.get('host') ?? 'http://localhost:3001');
  const words = await v3Words(id, STORY_DIR);
  const layout = runLayout({ shape: flags.values.get('shape'), layout: flags.values.get('layout') }, words);
  if (layout !== undefined && flags.on.has('gallery')) throw new Error('--gallery keeps plain 16:9 stories: not with a layout');
  return { id, words, pace, host, flags, ...(mode === undefined ? {} : { mode }), ...(layout === undefined ? {} : { layout }) };
}

/** The v3 stories one after another; every one is checked before the first request (a list of layouts must fit each). Returns the worst exit code. */
export async function runV3(ids: readonly string[], flags: Flags): Promise<number> {
  const contexts = await Promise.all(
    ids.map((id) =>
      contextOf(id, flags).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(ids.length > 1 ? `${id}: ${message}` : message);
      }),
    ),
  );
  let worst = 0;
  for (const context of contexts) worst = Math.max(worst, await runStory(context));
  return worst;
}

/** One v3 story: the mode the flags ask for. Returns the exit code. */
async function runStory(context: RunContext): Promise<number> {
  const { flags } = context;
  const [promptDir, answersDir] = [flags.values.get('prompt'), flags.values.get('answers')];
  if (promptDir !== undefined && answersDir !== undefined) throw new Error('--prompt and --answers are two steps: give one');
  if (promptDir !== undefined) return writePrompt(context, resolve(promptDir));
  if (answersDir !== undefined) return checkAgentAnswers(context, resolve(answersDir));
  return askModel(context);
}

/** Mode `prompt`: the files the lead gives the agent. */
async function writePrompt(context: RunContext, dir: string): Promise<number> {
  const { status, data } = await post(context, 'prompt');
  if (status !== 200 || data.system === undefined || data.user === undefined) {
    console.log(`The server answered ${status}: ${data.error ?? 'no prompt'}`);
    return 1;
  }
  const folder = join(dir, context.id);
  await mkdir(folder, { recursive: true });
  const { words } = context;
  const meta = {
    story: context.id,
    ...(context.mode === undefined ? {} : { mode: context.mode }),
    ...(context.layout === undefined ? {} : { layout: context.layout }),
    guideVersion: data.guideVersion,
    pace: context.pace,
    segments: words.segments,
    scenes: words.scenes,
    ...(words.style ? { style: words.style } : {}),
  };
  const files: Array<[string, string]> = [
    ['prompt.system.md', data.system],
    ['prompt.user.md', data.user],
    ['prompt.json', `${JSON.stringify(meta, null, 2)}\n`],
    ['agent-prompt.md', agentPrompt(data.system, data.user)],
  ];
  let kept = 0;
  for (const [name, text] of files) {
    if (await writeNew(join(folder, name), text)) kept += 1;
    else console.log(`Not written: ${join(folder, name)} exists.`);
  }
  console.log(`${context.id} ${context.mode ?? 'v3'} prompt (guide ${data.guideVersion ?? '?'}): ${kept} file(s) in ${folder}`);
  return kept === files.length ? 0 : 1;
}

/** Mode `answers`: the agent's answers so far, checked; the note for the next round, or the finished run. */
async function checkAgentAnswers(context: RunContext, dir: string): Promise<number> {
  const model = context.flags.values.get('model');
  if (!model) throw new Error('--answers needs --model <id>: the model the agent stands for');
  const folder = join(dir, context.id);
  const names = agentAnswerFiles(await readdir(folder));
  if (names.length === 0) throw new Error(`No answer-1.txt in ${folder}`);
  const meta = JSON.parse(await readFile(join(folder, 'prompt.json'), 'utf8')) as { guideVersion?: string; pace?: string; mode?: unknown; layout?: unknown } & StoredWords;
  if (!samePromptMode(meta, context.mode)) {
    console.log(`Stopped: ${join(folder, 'prompt.json')} was written for mode ${String(meta.mode ?? 'v3')}, this run is ${context.mode ?? 'v3'}. Start this story again from --prompt.`);
    return 1;
  }
  if (!samePromptLayout(meta, context.layout)) {
    console.log(`Stopped: ${join(folder, 'prompt.json')} was written for another shape or other layouts than this run has. Give the --shape and --layout of its prompt, or start this story again from --prompt.`);
    return 1;
  }
  if (!sameWords(meta, context.words)) {
    console.log(`Stopped: the words of ${context.id} are not the words in ${join(folder, 'prompt.json')}. The answers were written for the old words. Start this story again from --prompt.`);
    return 1;
  }
  const answers = await Promise.all(names.map((name) => readFile(join(folder, name), 'utf8')));
  const pace = meta.pace ?? context.pace;
  const { status, data } = await post({ ...context, pace }, 'answers', { answers, source: `${model} (agent)` });
  if (status !== 200) {
    console.log(`The server answered ${status}: ${data.error ?? 'no message'}`);
    return 1;
  }
  if (data.guideVersion !== meta.guideVersion) {
    console.log(`Stopped: the guide changed (prompt.json has ${meta.guideVersion ?? 'none'}, the server ${data.guideVersion ?? 'none'}). Start this story again from --prompt.`);
    return 1;
  }
  if (data.done !== true) {
    const retry = join(folder, `retry-${answers.length}.md`);
    if (!(await writeNew(retry, data.next ?? ''))) console.log(`Not written: ${retry} exists.`);
    console.log(`${context.id} v3 ${model} (agent): ${summary(data)}`);
    console.log(`Send ${retry} to the same agent, word for word, save its reply as ${join(folder, `answer-${answers.length + 1}.txt`)}, and run this again.`);
    return 2;
  }
  return finish({ ...context, pace }, { ...data, model }, true);
}

/** Mode `model`: the model writes the story through the route. */
async function askModel(context: RunContext): Promise<number> {
  const provider = context.flags.values.get('provider');
  if (provider !== undefined && !PROVIDERS.includes(provider)) throw new Error(`Unknown provider "${provider}"`);
  const modelId = context.flags.values.get('model');
  const model = provider ? { provider, ...(modelId ? { model: modelId } : {}) } : undefined;
  const { status, data } = await post(context, 'model', model ? { model } : {});
  if (status !== 200) {
    console.log(`The server answered ${status}: ${data.error ?? 'no message'}`);
    return 1;
  }
  return finish(context, data, false);
}

/** A finished run: the run file, the draft answer, and with `--gallery` a version of the pattern (key frames: the run file only). */
async function finish(context: RunContext, data: V3Answer, isAgent: boolean): Promise<number> {
  const model = data.model ?? 'model';
  const time = new Date().toISOString().replace(/:/g, '-');
  await mkdir(RUNS_DIR, { recursive: true });
  const { mode, layout } = context;
  const runFile = join(RUNS_DIR, v3RunFileName({ id: context.id, pace: context.pace, model, isAgent, ...(mode === undefined ? {} : { mode }), ...(layout === undefined ? {} : { layoutKey: layoutKey(layout) }), time }));
  console.log(`${context.id} ${mode ?? 'v3'} ${model}${isAgent ? ' (agent)' : ''}: ${summary(data)}`);
  const built = builtRound(data);
  const gallery = context.flags.on.has('gallery') ? await toGallery(context, data, built, isAgent, runFile) : undefined;
  const { words } = context;
  const run = {
    story: context.id,
    ...(mode === undefined ? {} : { mode }),
    ...(layout === undefined ? {} : { layout }),
    segments: words.segments,
    scenes: words.scenes,
    ...(words.style ? { style: words.style } : {}),
    pace: context.pace,
    ok: data.ok === true,
    done: data.done === true,
    guideVersion: data.guideVersion ?? '',
    attempts: data.attempts ?? [],
    project: data.project ?? null,
    projectAttempt: data.projectAttempt ?? null,
    answer: typeof data.answer === 'string' ? data.answer : '',
    provider: data.provider ?? '',
    model,
    isAgent,
    usage: data.usage ?? null,
    costUsd: data.costUsd ?? null,
    seconds: data.seconds ?? 0,
    ...(gallery ? { gallery } : {}),
    ...(mode === undefined ? {} : { sheet: data.sheet ?? null }),
  };
  await writeFile(runFile, `${JSON.stringify(run, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  console.log(`Run kept in ${runFile}`);
  if (mode === undefined && layout === undefined) await keepDraft(context.id, model, built?.answer ?? null);
  return 0;
}

/** H11: the answer of the round that built the project, parsed and pretty-printed, beside the hand answers; never over an existing file. */
async function keepDraft(id: FrameAreaId, model: string, answer: string | null): Promise<void> {
  if (answer === null) {
    console.log('No draft answer kept: no round built a project.');
    return;
  }
  const value = parseAnswer(answer);
  if (value === null) {
    console.log('No draft answer kept: the answer is not JSON.');
    return;
  }
  const target = join(DRAFTS_DIR, draftAnswerName(id, v3ModelName(model).key));
  await mkdir(DRAFTS_DIR, { recursive: true });
  console.log((await writeNew(target, `${JSON.stringify(value, null, 2)}\n`)) ? `Draft answer kept in ${target}` : `No draft answer kept: ${target} exists.`);
}

/** H10: the project as a version of the story's gallery pattern. */
async function toGallery(context: RunContext, data: V3Answer, built: { faults: number } | null, isAgent: boolean, runFile: string): Promise<{ patternId: string; versionId: string } | undefined> {
  const { galleryDir } = context.words;
  if (galleryDir === undefined) return report('Not in the gallery: the story has no gallery pattern.');
  if (built === null) return report('Not in the gallery: no round built a project.');
  const { faults } = built;
  if (faults > 0 && !context.flags.on.has('keep-faults')) return report('Not in the gallery: the final answer has faults.');
  const dir = join(STORY_DIR, galleryDir);
  const patternFile = join(dir, 'pattern.json');
  const pattern = JSON.parse(await readFile(patternFile, 'utf8')) as { id: string; versions: Array<{ id: string }> };
  const version = v3Version({ taken: new Set(pattern.versions.map((each) => each.id)), model: data.model ?? 'model', isAgent, faults, runFile });
  if (version === null) return report('Not in the gallery: too many versions of this model.');
  if (!(await writeNew(join(dir, version.file), `${JSON.stringify(data.project, null, 2)}\n`))) return report(`Not in the gallery: ${version.file} exists.`);
  const records = await keepInput(context, data, { dir, versionId: version.id, isAgent, faults, runFile });
  await writeFile(patternFile, `${JSON.stringify({ ...pattern, versions: [...pattern.versions, { ...version, ...records }] }, null, 2)}\n`, 'utf8');
  console.log(`Gallery: ${galleryDir} version ${version.id}`);
  return { patternId: pattern.id, versionId: version.id };
}

/**
 * What the version was made from (`<version>.input.json`) and the prompt the model read (`<version>.prompt.json`,
 * asked again of the route without a model call; kept only when its guide is the one of the run).
 */
async function keepInput(
  context: RunContext,
  data: V3Answer,
  where: { dir: string; versionId: string; isAgent: boolean; faults: number; runFile: string },
): Promise<{ input?: string; prompt?: string }> {
  const names = inputFiles(where.versionId);
  const { words } = context;
  const model = data.model ?? 'model';
  const input = v3Input({
    segments: words.segments,
    scenes: words.scenes,
    ...(words.style ? { style: words.style } : {}),
    guide: { pace: context.pace },
    guideVersion: data.guideVersion ?? '',
    provider: data.provider ?? '',
    model: { id: model, label: v3ModelName(model).label },
    isAgent: where.isAgent,
    attempts: (data.attempts ?? []).length,
    faults: where.faults,
    costUsd: data.costUsd ?? null,
    seconds: data.seconds ?? 0,
    at: new Date().toISOString(),
    runFile: `test-runs/v3/${basename(where.runFile)}`,
  });
  const kept: { input?: string; prompt?: string } = {};
  if (await writeNew(join(where.dir, names.input), `${JSON.stringify(input, null, 2)}\n`)) kept.input = names.input;
  const { status, data: asked } = await post(context, 'prompt');
  if (status !== 200 || asked.system === undefined || asked.user === undefined || asked.guideVersion !== data.guideVersion) {
    console.log('No prompt kept: the server did not give the prompt of this run.');
    return kept;
  }
  const prompt = { guideVersion: asked.guideVersion, system: asked.system, user: asked.user };
  if (await writeNew(join(where.dir, names.prompt), `${JSON.stringify(prompt, null, 2)}\n`)) kept.prompt = names.prompt;
  return kept;
}

function report(text: string): undefined {
  console.log(text);
  return undefined;
}
