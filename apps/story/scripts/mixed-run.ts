/**
 * Ask the running story dev server to write a story in mixed mode for the words of one player demo
 * (a use case or a voice demo), and keep the answer.
 *
 *   pnpm --filter @visual-flow/story mixed-run <demo id> [--variant open|layouts-first|free-first|l0]
 *     [--model <id>] [--provider <id>] [--host <url>] [--save] [--keep-faults]
 *     [--pace calm|lively|by-content] [--tag <word>] [--gallery] [--group <gallery group>] [--set <name>] [--revise <run file> --notes <judge.json>]
 *
 * The words are the spoken lines of the demo as it is today (its v1), so v1 and v2 say the same.
 * The whole answer goes to a new file `test-runs/mixed/<demo>-<variant>-<model>-<time>.json`. With
 * `--save` and an answer without faults (or any, with `--keep-faults`), the project goes to
 * `use-cases/v2/<demo>.project.json`; an existing file is never overwritten. With `--gallery`, it
 * becomes a version of the demo's pattern in `gallery/use-cases/<demo>/` (`mixed-gallery.ts` made it).
 * With `--group <name>`, the words are those of `gallery/<name>/<demo>/words.narration.md` (new words for
 * the same use case) and `--gallery` adds the version there; `--save` is refused, as v2 keeps the old words.
 * With `--group <name> --set <set>`, every id of that set in `scripts/briefs/<group>.json` is run in turn
 * (`{ "sets": { "<set>": ["<id>", …] } }`), one after another. `--pace` picks the pace part of the `l0`
 * guide (default calm); a gallery version made with another pace is named after it (`l0-lively`).
 * A use case of a group with `words.scenes.md` beside its words (the same words with scene lines,
 * `# title` and `> what it shows`) is run with those scenes, and its version ends in `-scenes`.
 * `--tag <word>` ends the name of the run and its version with that word (`l0-by-content-helpers`), to tell rounds apart.
 * `--ask-helpers` asks the model, after its last answer and in the same chat, which helpers it used and why
 * not the others (`HELPER_QUESTION`); the reply is printed and kept in the run file under `asked`.
 * `--ask-helpers --about <run file>` asks the same about the answer of an earlier run, with the words,
 * scenes, style and pace of the demo now; no story is written, and the reply goes to a new file beside the run.
 *
 * Spec v3 (FA P6, `v3-run.ts`): `mixed-run <fa id> --format v3 …` or `mixed-run --format v3 --set <sol|opus> …`
 * (sets in `scripts/briefs/frame-areas.json`) asks `/api/v3-agent` for a story with the words of a frame-area story;
 * `--pace` defaults to by-content; `--gallery` and `--keep-faults` as above. `--prompt <dir>` writes the prompt
 * files for an agent; `--answers <dir> --model <id>` checks the agent's `answer-<n>.txt` files instead of calling a model.
 * `mixed-run <fa id> --format v3 --mode key-frames …` (SB P3.6) asks `/api/storyboard-agent` for a storyboard (key frames
 * and hints) on the same paths; the run file ends `-key-frames-<time>.json` and holds the sheet; not with `--gallery` or `--keep-faults`.
 * Both take `--shape 16:9|9:16` and `--layout <word>[,<word>…]` (RS P4.6): one word for the whole story, or one per scene, as
 * `beside-left`, `stacked-bottom` or `content` (all of them in `v3-run.ts`); not with `--gallery`.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scenePlan, type Project, type SceneNote } from '@visual-flow/story-core';
import { withDemoVoice } from '../src/components/voice-demos';
import { demoSegments, isDemo } from './mixed-words';
import { parseFlags, postJson, reviseFrom, slugOf, writeNew } from './run-http';
import { runV3 } from './v3-run';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNS_DIR = join(STORY_DIR, 'test-runs', 'mixed');
const V2_DIR = join(STORY_DIR, 'use-cases', 'v2');
const GALLERY_ROOT = join(STORY_DIR, 'gallery');
const GROUP = /^[a-z0-9-]+$/;
const VARIANTS = ['open', 'layouts-first', 'free-first', 'l0'];
const PACES = ['calm', 'lively', 'by-content'];
const PROVIDERS = ['anthropic', 'openai', 'google', 'ollama'];

/** The question of `--ask-helpers`: which helpers were used, and why not the others. */
const HELPER_QUESTION = [
  'A question about the story you just wrote; do not change it.',
  'For each of these parts of the guide, say in one or two sentences whether you used it, and if not, why not:',
  'the helpers `reveal`, `slots` and `stagger`; the `item` preset of a panel; templates; the looks `corners`, `shadow`, `border`, `fill`.',
  'When you did not use one, say which it was: the words did not call for it; you did not notice it; its fixed parts did not fit what you wanted (name the part);',
  'you preferred your own elements and timing (say what they give that the helper does not); or the guide was unclear (quote the unclear words).',
  'Be honest and specific.',
].join(' ');

interface MixedAnswer {
  ok?: boolean;
  error?: string;
  attempts?: Array<{ seconds: number; answerChars: number; modes: string[]; faults: string[] }>;
  project?: unknown;
  answer?: unknown;
  guideVersion?: string;
  model?: string;
  seconds?: number;
  costUsd?: number | null;
  asked?: { question: string; reply: string; costUsd: number | null };
}

function summary(data: MixedAnswer): string {
  const attempts = data.attempts ?? [];
  const faults = attempts.map((attempt) => attempt.faults.length).join(', ');
  const modes = attempts.at(-1)?.modes.join(' ') ?? '';
  return `${data.ok ? 'ok' : 'FAULTS'} · attempts ${attempts.length} · faults per attempt ${faults} · scenes ${modes} · ${data.seconds ?? '?'} s · cost ${data.costUsd ?? 'unknown'} USD`;
}

type Flags = ReturnType<typeof parseFlags>;
/** The flags with a value, those of `--format v3` (`v3-run.ts`) included. */
const VALUED = ['about', 'answers', 'format', 'group', 'host', 'layout', 'mode', 'model', 'notes', 'pace', 'prompt', 'provider', 'revise', 'set', 'shape', 'tag', 'variant'];

/** The ids of a named set of a gallery group (`scripts/briefs/<group>.json`). */
async function setIds(group: string, set: string): Promise<string[]> {
  const file = join(STORY_DIR, 'scripts', 'briefs', `${group}.json`);
  const sets = (JSON.parse(await readFile(file, 'utf8')) as { sets?: Record<string, unknown> }).sets ?? {};
  const ids = sets[set];
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) throw new Error(`No set "${set}" in ${file}: the sets are ${Object.keys(sets).join(', ')}`);
  return ids as string[];
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2), ['save', 'keep-faults', 'gallery', 'ask-helpers'], VALUED);
  const set = flags.values.get('set');
  const format = flags.values.get('format');
  if (format !== undefined) return runFormat(format, set, flags);
  if (flags.values.has('shape') || flags.values.has('layout')) throw new Error('--shape and --layout go with --format v3');
  if (set === undefined) return runOne(flags.positional[0] ?? '', flags);
  if (flags.on.has('save') || flags.values.has('revise') || flags.values.has('about')) throw new Error('--set runs new stories only: not with --save, --revise or --about');
  let worst = 0;
  for (const id of await setIds(flags.values.get('group') ?? 'use-cases', set)) worst = Math.max(worst, await runOne(id, flags));
  return worst;
}

/** `--format v3`: a frame-area story, or each of a set of `scripts/briefs/frame-areas.json`, through the v3 route (`v3-run.ts`). */
async function runFormat(format: string, set: string | undefined, flags: Flags): Promise<number> {
  if (format !== 'v3') throw new Error(`Unknown format "${format}": the only one is v3`);
  return runV3(set === undefined ? [flags.positional[0] ?? ''] : await setIds('frame-areas', set), flags);
}

async function runOne(id: string, { values, on }: Flags): Promise<number> {
  const group = values.get('group') ?? 'use-cases';
  if (!GROUP.test(group)) throw new Error(`Unknown gallery group "${group}"`);
  if (!(group === 'use-cases' ? isDemo(id) : GROUP.test(id))) throw new Error(`Usage: mixed-run <demo id> [--variant ${VARIANTS.join('|')}] … Unknown demo "${id}"`);
  const variant = values.get('variant') ?? 'open';
  if (!VARIANTS.includes(variant)) throw new Error(`Unknown variant "${variant}"`);
  const pace = values.get('pace');
  if (pace !== undefined && !PACES.includes(pace)) throw new Error(`Unknown pace "${pace}": ${PACES.join(', ')}`);
  const provider = values.get('provider') ?? null;
  if (provider !== null && !PROVIDERS.includes(provider)) throw new Error(`Unknown provider "${provider}"`);
  const modelId = values.get('model') ?? null;
  const model = provider ? { provider, ...(modelId ? { model: modelId } : {}) } : undefined;
  const [runFile, notes] = [values.get('revise'), values.get('notes')];
  if ((runFile === undefined) !== (notes === undefined)) throw new Error('--revise and --notes go together');
  const revise = runFile && notes ? await reviseFrom(runFile, notes) : undefined;
  if (group !== 'use-cases' && on.has('save')) throw new Error('--save keeps the old words: not with --group');
  const { segments, scenes } = group === 'use-cases' && isDemo(id) ? { segments: demoSegments(id), scenes: [] } : await groupWords(group, id);
  const style = group === 'use-cases' ? undefined : await groupStyle(group, id);
  // The name of the run and of its gallery version: the variant, the pace when it is not the default, and "scenes" when the author gave some.
  const tag = values.get('tag');
  if (tag !== undefined && !/^[a-z0-9]+$/.test(tag)) throw new Error('--tag is one word of lowercase letters and digits');
  const label = [variant, ...(pace && pace !== 'calm' ? [pace] : []), ...(scenes.length > 0 ? ['scenes'] : []), ...(tag ? [tag] : [])].join('-');
  const host = new URL(values.get('host') ?? 'http://localhost:3001');
  const about = values.get('about');
  const ask = on.has('ask-helpers') ? { question: HELPER_QUESTION, ...(about ? { previous: await answerOf(about) } : {}) } : undefined;
  if (about && !ask) throw new Error('--about goes with --ask-helpers');
  const request = { segments, variant, ...(scenes.length > 0 ? { scenes } : {}), ...(pace ? { guide: { pace } } : {}), ...(style ? { style } : {}), ...(model ? { model } : {}), ...(ask ? { ask } : {}) };
  if (about) return askAbout(host, request, about);
  const { status, data } = await postJson<MixedAnswer>(host, '/api/mixed-agent', { ...request, ...(revise ? { revise } : {}) });
  if (status !== 200) {
    console.log(`The server answered ${status}: ${data.error ?? 'no message'}`);
    return 1;
  }
  const time = new Date().toISOString().replace(/:/g, '-');
  await mkdir(RUNS_DIR, { recursive: true });
  const kept = join(RUNS_DIR, `${id}-${label}-${slugOf(data.model ?? modelId ?? 'default')}-${time}.json`);
  await writeFile(kept, JSON.stringify({ demo: id, segments, ...data }, null, 2), { encoding: 'utf8', flag: 'wx' });
  console.log(`${id} ${label}: ${summary(data)}`);
  console.log(`Answer kept in ${kept}`);
  if (data.asked) console.log(`Asked why (${data.asked.costUsd ?? '?'} USD):\n${data.asked.reply}`);
  // A voice demo's v2 plays on the time of the demo's recording, as its v1 does.
  if (data.project != null) data.project = withDemoVoice(id, data.project as Project);
  const keep = data.project != null && (data.ok === true || on.has('keep-faults'));
  if (on.has('gallery')) console.log(keep ? await toGallery(group, id, label, data, kept) : 'Not in the gallery: the final answer has faults.');
  if (!on.has('save')) return 0;
  if (data.project == null || (!data.ok && !on.has('keep-faults'))) {
    console.log('Not saved: the final answer has faults.');
    return 1;
  }
  await mkdir(V2_DIR, { recursive: true });
  const target = join(V2_DIR, `${id}.project.json`);
  if (!(await writeNew(target, `${JSON.stringify(data.project, null, 2)}\n`))) {
    console.log(`Not saved: ${target} exists already and is never overwritten.`);
    return 1;
  }
  console.log(`Project saved to ${target}`);
  // The model's answer beside it, so the player can show what each picture was made from.
  const answer = { demo: id, variant, model: data.model, guideVersion: data.guideVersion, run: basename(kept), answer: data.answer };
  await writeNew(join(V2_DIR, `${id}.answer.json`), `${JSON.stringify(answer, null, 2)}\n`);
  return 0;
}

/** The project as a new version of the demo's gallery pattern; the version id counts up. */
/** The expected style of a use case in another gallery group, from its `pattern.json`. */
async function groupStyle(group: string, id: string): Promise<string | undefined> {
  const pattern = JSON.parse(await readFile(join(GALLERY_ROOT, group, id, 'pattern.json'), 'utf8')) as { style?: unknown };
  return typeof pattern.style === 'string' ? pattern.style : undefined;
}

const paragraphs = (text: string): string[] => text.split(/\r?\n\s*\r?\n/).map((part) => part.trim()).filter((part) => part !== '');

/**
 * The words of a use case in another gallery group: its paragraphs, in order. Its scenes, when it
 * has some, are those of `words.scenes.md` beside it: the same words with scene lines (`# title`,
 * `> what it shows`), which must say exactly what the words say.
 */
async function answerOf(runFile: string): Promise<string> {
  const run = JSON.parse(await readFile(runFile, 'utf8')) as { answer?: unknown };
  if (typeof run.answer !== 'string') throw new Error(`${runFile} has no answer`);
  return run.answer;
}

/** Asks the helper question about an earlier run's answer; the reply goes to a new file beside the run. */
async function askAbout(host: URL, request: Record<string, unknown>, runFile: string): Promise<number> {
  const { status, data } = await postJson<MixedAnswer>(host, '/api/mixed-agent', request);
  if (status !== 200 || !data.asked) {
    console.log(`The server answered ${status}: ${data.error ?? 'no reply'}`);
    return 1;
  }
  const target = runFile.replace(/\.json$/, '.asked.json');
  if (!(await writeNew(target, `${JSON.stringify({ run: basename(runFile), ...data.asked }, null, 2)}\n`))) console.log(`Not kept: ${target} exists.`);
  console.log(`${basename(runFile)} (${data.asked.costUsd ?? '?'} USD):\n${data.asked.reply}`);
  return 0;
}

async function groupWords(group: string, id: string): Promise<{ segments: string[]; scenes: SceneNote[] }> {
  const dir = join(GALLERY_ROOT, group, id);
  const words = paragraphs(await readFile(join(dir, 'words.narration.md'), 'utf8'));
  const scened = await readFile(join(dir, 'words.scenes.md'), 'utf8').catch(() => null);
  if (scened === null) return { segments: words, scenes: [] };
  const plan = scenePlan(scened, paragraphs);
  if (plan.problems.length > 0) throw new Error(plan.problems.join('\n'));
  if (plan.segments.join('\n') !== words.join('\n')) throw new Error(`${dir}/words.scenes.md does not say what words.narration.md says`);
  return { segments: words, scenes: plan.scenes };
}

async function toGallery(group: string, id: string, variant: string, data: MixedAnswer, runFile: string): Promise<string> {
  const dir = join(GALLERY_ROOT, group, id);
  const patternFile = join(dir, 'pattern.json');
  const pattern = JSON.parse(await readFile(patternFile, 'utf8')) as { versions: Array<{ id: string }> };
  const taken = new Set(pattern.versions.map((version) => version.id));
  const versionId = [variant, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${variant}-${n}`)].find((each) => !taken.has(each));
  if (!versionId) return 'Not in the gallery: too many versions of this variant.';
  const file = `${versionId}-${slugOf(data.model ?? 'model')}.project.json`;
  if (!(await writeNew(join(dir, file), `${JSON.stringify(data.project, null, 2)}\n`))) return `Not in the gallery: ${file} exists.`;
  const source = `${data.model ?? 'model'}, mixed-run ${variant}, test-runs/mixed/${runFile.split(/[\\/]/).at(-1)}${data.ok ? '' : ' (with faults)'}`;
  const version = { id: versionId, label: `Mixed, ${variant}`, style: 'cinematic', file, source };
  await writeFile(patternFile, `${JSON.stringify({ ...pattern, versions: [...pattern.versions, version] }, null, 2)}\n`, 'utf8');
  return `Gallery: ${group}/${id} version ${versionId}`;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.log(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
