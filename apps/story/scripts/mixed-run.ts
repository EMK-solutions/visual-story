/**
 * Ask the running story dev server to write a story in mixed mode for the words of one player demo
 * (a use case or a voice demo), and keep the answer.
 *
 *   pnpm --filter @visual-flow/story mixed-run <demo id> [--variant open|layouts-first|free-first]
 *     [--model <id>] [--provider <id>] [--host <url>] [--save] [--keep-faults]
 *     [--gallery] [--revise <run file> --notes <judge.json>]
 *
 * The words are the spoken lines of the demo as it is today (its v1), so v1 and v2 say the same.
 * The whole answer goes to a new file `test-runs/mixed/<demo>-<variant>-<model>-<time>.json`. With
 * `--save` and an answer without faults (or any, with `--keep-faults`), the project goes to
 * `use-cases/v2/<demo>.project.json`; an existing file is never overwritten. With `--gallery`, it
 * becomes a version of the demo's pattern in `gallery/use-cases/<demo>/` (`mixed-gallery.ts` made it).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Project } from '@visual-flow/story-core';
import { withDemoVoice } from '../src/components/voice-demos';
import { demoSegments, isDemo } from './mixed-words';
import { parseFlags, postJson, reviseFrom, slugOf, writeNew } from './run-http';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNS_DIR = join(STORY_DIR, 'test-runs', 'mixed');
const V2_DIR = join(STORY_DIR, 'use-cases', 'v2');
const GALLERY_DIR = join(STORY_DIR, 'gallery', 'use-cases');
const VARIANTS = ['open', 'layouts-first', 'free-first'];
const PROVIDERS = ['anthropic', 'openai', 'google', 'ollama'];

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
}

function summary(data: MixedAnswer): string {
  const attempts = data.attempts ?? [];
  const faults = attempts.map((attempt) => attempt.faults.length).join(', ');
  const modes = attempts.at(-1)?.modes.join(' ') ?? '';
  return `${data.ok ? 'ok' : 'FAULTS'} · attempts ${attempts.length} · faults per attempt ${faults} · scenes ${modes} · ${data.seconds ?? '?'} s · cost ${data.costUsd ?? 'unknown'} USD`;
}

async function main(): Promise<number> {
  const { values, on, positional } = parseFlags(process.argv.slice(2), ['save', 'keep-faults', 'gallery']);
  const id = positional[0] ?? '';
  if (!isDemo(id)) throw new Error(`Usage: mixed-run <demo id> [--variant ${VARIANTS.join('|')}] … Unknown demo "${id}"`);
  const variant = values.get('variant') ?? 'open';
  if (!VARIANTS.includes(variant)) throw new Error(`Unknown variant "${variant}"`);
  const provider = values.get('provider') ?? null;
  if (provider !== null && !PROVIDERS.includes(provider)) throw new Error(`Unknown provider "${provider}"`);
  const modelId = values.get('model') ?? null;
  const model = provider ? { provider, ...(modelId ? { model: modelId } : {}) } : undefined;
  const [runFile, notes] = [values.get('revise'), values.get('notes')];
  if ((runFile === undefined) !== (notes === undefined)) throw new Error('--revise and --notes go together');
  const revise = runFile && notes ? await reviseFrom(runFile, notes) : undefined;
  const segments = demoSegments(id);
  const host = new URL(values.get('host') ?? 'http://localhost:3001');
  const { status, data } = await postJson<MixedAnswer>(host, '/api/mixed-agent', { segments, variant, ...(model ? { model } : {}), ...(revise ? { revise } : {}) });
  if (status !== 200) {
    console.log(`The server answered ${status}: ${data.error ?? 'no message'}`);
    return 1;
  }
  const time = new Date().toISOString().replace(/:/g, '-');
  await mkdir(RUNS_DIR, { recursive: true });
  const kept = join(RUNS_DIR, `${id}-${variant}-${slugOf(data.model ?? modelId ?? 'default')}-${time}.json`);
  await writeFile(kept, JSON.stringify({ demo: id, segments, ...data }, null, 2), { encoding: 'utf8', flag: 'wx' });
  console.log(`${id} ${variant}: ${summary(data)}`);
  console.log(`Answer kept in ${kept}`);
  // A voice demo's v2 plays on the time of the demo's recording, as its v1 does.
  if (data.project != null) data.project = withDemoVoice(id, data.project as Project);
  const keep = data.project != null && (data.ok === true || on.has('keep-faults'));
  if (on.has('gallery')) console.log(keep ? await toGallery(id, variant, data, kept) : 'Not in the gallery: the final answer has faults.');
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
async function toGallery(id: string, variant: string, data: MixedAnswer, runFile: string): Promise<string> {
  const dir = join(GALLERY_DIR, id);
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
  return `Gallery: ${id} version ${versionId}`;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.log(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
