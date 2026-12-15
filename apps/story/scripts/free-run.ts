/**
 * Ask the running story dev server to write a whole story project (the free level) for the words
 * of one pattern folder, and keep the answer.
 *
 *   pnpm --filter @visual-flow/story free-run <folder under gallery/> [--model <id>] [--provider <id>] [--host <url>]
 *     [--save] [--letter <d>] [--keep-faults] [--revise <run file> --notes <judge.json>]
 *
 * The whole answer goes to a new file `test-runs/gallery-free/<slug>-<model>-<time>.json`. With `--save`
 * and an answer without faults (or any answer, with `--keep-faults`), the project goes to
 * `<letter>-<model>.project.json` in the pattern folder; an existing file is never overwritten.
 * With `--revise`, the model starts from the answer of an earlier run file and revises it along the
 * issues of a judge's answer (`judge.json` of `judge-run`).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const GALLERY_DIR = join(STORY_DIR, 'gallery');
const RUNS_DIR = join(STORY_DIR, 'test-runs', 'gallery-free');
const PROVIDERS = ['anthropic', 'openai', 'google', 'ollama'];

interface Options {
  folder: string;
  model: string | null;
  provider: string | null;
  host: string;
  save: boolean;
  letter: string;
  keepFaults: boolean;
  revise: string | null;
  notes: string | null;
}

interface FreeAnswer {
  ok?: boolean;
  error?: string;
  attempts?: Array<{ seconds: number; answerChars: number; faults: string[] }>;
  project?: unknown;
  model?: string;
  seconds?: number;
  costUsd?: number | null;
}

function parseArgs(argv: string[]): Options {
  const values = new Map<string, string>();
  const positional: string[] = [];
  let save = false;
  let keepFaults = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg === '--save') save = true;
    else if (arg === '--keep-faults') keepFaults = true;
    else if (arg.startsWith('--')) values.set(arg.slice(2), argv[++index] ?? '');
    else positional.push(arg);
  }
  const folder = positional[0];
  if (!folder) throw new Error('Usage: free-run <folder under gallery/> [--model <id>] [--provider <id>] [--host <url>] [--save]');
  const letter = values.get('letter') ?? 'd';
  if (!/^[a-z][a-z0-9]{0,3}$/.test(letter)) throw new Error('--letter is a short lower-case name such as d or e');
  const revise = values.get('revise') ?? null;
  const notes = values.get('notes') ?? null;
  if ((revise === null) !== (notes === null)) throw new Error('--revise and --notes go together');
  return { folder, model: values.get('model') ?? null, provider: values.get('provider') ?? null, host: values.get('host') ?? 'http://localhost:3001', save, letter, keepFaults, revise, notes };
}

/** POST JSON with node:http, so a slow model is not cut off by fetch's header timeout. */
function postJson(host: URL, path: string, body: unknown): Promise<{ status: number; data: FreeAnswer }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = request(
      { hostname: host.hostname, port: host.port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 0 },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data: FreeAnswer;
          try {
            data = JSON.parse(text) as FreeAnswer;
          } catch {
            data = { error: text.slice(0, 300) };
          }
          resolve({ status: response.statusCode ?? 0, data });
        });
      },
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

/** The earlier answer and the judge's issues as notes, one line each. */
async function reviseFrom(runFile: string, judgeFile: string): Promise<{ answer: string; notes: string }> {
  const run = JSON.parse(await readFile(runFile, 'utf8')) as { answer?: unknown };
  if (typeof run.answer !== 'string') throw new Error(`${runFile} has no answer`);
  const judged = JSON.parse(await readFile(judgeFile, 'utf8')) as { answer?: { summary?: string; issues?: Array<{ still: string; note: string; severity: string }> } };
  const answer = judged.answer;
  if (!answer?.issues) throw new Error(`${judgeFile} has no judge answer`);
  const notes = [answer.summary ?? '', ...answer.issues.map((issue) => `- ${issue.still} (${issue.severity}): ${issue.note}`)].join('\n');
  return { answer: run.answer, notes };
}

const slugOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');

/** Writes a file that must not exist yet. Returns false when it does. */
async function writeNew(file: string, text: string): Promise<boolean> {
  try {
    await writeFile(file, text, { encoding: 'utf8', flag: 'wx' });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

function summary(data: FreeAnswer): string {
  const attempts = data.attempts ?? [];
  const faults = attempts.map((attempt) => attempt.faults.length).join(', ');
  const chars = attempts.reduce((sum, attempt) => sum + attempt.answerChars, 0);
  return `${data.ok ? 'ok' : 'FAULTS'} · attempts ${attempts.length} · faults per attempt ${faults} · ${data.seconds ?? '?'} s · ${chars} chars · cost ${data.costUsd ?? 'unknown'} USD`;
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const folder = join(GALLERY_DIR, options.folder);
  const words = await readFile(join(folder, 'words.narration.md'), 'utf8');
  if (options.provider !== null && !PROVIDERS.includes(options.provider)) throw new Error(`Unknown provider "${options.provider}"`);
  const model = options.provider ? { provider: options.provider, ...(options.model ? { model: options.model } : {}) } : undefined;
  const revise = options.revise && options.notes ? await reviseFrom(options.revise, options.notes) : undefined;
  const { status, data } = await postJson(new URL(options.host), '/api/free-agent', { words, ...(model ? { model } : {}), ...(revise ? { revise } : {}) });
  if (status !== 200) {
    console.log(`The server answered ${status}: ${data.error ?? 'no message'}`);
    return 1;
  }
  const modelSlug = slugOf(data.model ?? options.model ?? 'default');
  const time = new Date().toISOString().replace(/:/g, '-');
  await mkdir(RUNS_DIR, { recursive: true });
  const runFile = join(RUNS_DIR, `${basename(folder)}-${modelSlug}-${time}.json`);
  await writeFile(runFile, JSON.stringify(data, null, 2), { encoding: 'utf8', flag: 'wx' });
  console.log(summary(data));
  console.log(`Answer kept in ${runFile}`);
  if (!options.save) return 0;
  if (data.project === undefined || data.project === null || (!data.ok && !options.keepFaults)) {
    console.log('Not saved: the final answer has faults.');
    return 1;
  }
  const target = join(folder, `${options.letter}-${modelSlug}.project.json`);
  if (!(await writeNew(target, `${JSON.stringify(data.project, null, 2)}\n`))) {
    console.log(`Not saved: ${target} exists already and is never overwritten.`);
    return 1;
  }
  console.log(`Project saved to ${target}`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.log(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
