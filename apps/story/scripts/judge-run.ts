/**
 * Draw the stills of gallery versions with the installed Chrome, ask a vision model to judge them along
 * `gallery/judge-rubric.md`, and keep the answers. The dev server holds the keys: this script sends the
 * pictures to its `/api/judge` and reads no key.
 *
 *   pnpm --filter @visual-flow/story judge-run <patternId|all> [--version <id>] [--provider openai] [--model gpt-6.2-sol]
 *                                              [--host http://localhost:3001] [--max-cost 1.0]
 *   pnpm --filter @visual-flow/story judge-run --report <runStamp>
 *
 * Every run writes a new folder `test-runs/gallery-judge/<runStamp>/<patternId>/<versionId>/` with the stills
 * (`<nn>-<label>.png`) and `judge.json`, and ends with `report.md` in the run folder: the judge's verdicts next
 * to the author's marks. Chrome is `CHROME_PATH`, or the usual place on Windows.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import type { Project } from '@visual-flow/story-core';
import { marksFileSchema, type GalleryList, type GalleryVersionAnswer } from '../src/lib/gallery-types';
import { judgeStills } from '../src/lib/judge-stills';
import { agreementReport, type JudgeRecord } from '../src/lib/judge-report';
import type { JudgeResponse } from '../src/lib/judge-types';
import { stillSize } from './still-size';

const STORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNS_DIR = join(STORY_DIR, 'test-runs', 'gallery-judge');
const MARKS_FILE = join(STORY_DIR, 'gallery', 'marks.json');
const DEFAULT_CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const READY_TIMEOUT_MS = 90_000;
/** Next's dev badge sits in a corner of every page of the dev server. */
const HIDE_DEV_BADGE = 'nextjs-portal { display: none !important; }';

interface Options {
  target: string | null;
  version: string | null;
  provider: string;
  model: string;
  host: string;
  maxCost: number;
  report: string | null;
}

function parseArgs(argv: string[]): Options {
  const values = new Map<string, string>();
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg.startsWith('--')) values.set(arg.slice(2), argv[++index] ?? '');
    else positional.push(arg);
  }
  const maxCost = Number(values.get('max-cost') ?? '1.0');
  if (!Number.isFinite(maxCost) || maxCost <= 0) throw new Error('--max-cost must be a number above 0');
  const report = values.get('report') ?? null;
  if (!report && !positional[0]) throw new Error('Usage: judge-run <patternId|all> [--version <id>] [--provider <id>] [--model <id>] [--host <url>] [--max-cost <usd>]  |  judge-run --report <runStamp>');
  return {
    target: positional[0] ?? null,
    version: values.get('version') ?? null,
    provider: values.get('provider') ?? 'openai',
    model: values.get('model') ?? 'gpt-6.2-sol',
    host: (values.get('host') ?? 'http://localhost:3001').replace(/\/$/, ''),
    maxCost,
    report,
  };
}

/** POST JSON with node:http, so a slow model is not cut off by fetch's header timeout. */
function postJson(host: URL, path: string, body: unknown): Promise<{ status: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = request(
      { hostname: host.hostname, port: host.port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 0 },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data: unknown;
          try {
            data = JSON.parse(text);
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

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `${url} answered ${response.status}`);
  return data;
}

const slugOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

async function writeReport(runDir: string, runStamp: string): Promise<string> {
  const records: JudgeRecord[] = [];
  for (const pattern of await readdir(runDir, { withFileTypes: true })) {
    if (!pattern.isDirectory()) continue;
    for (const version of await readdir(join(runDir, pattern.name), { withFileTypes: true })) {
      if (!version.isDirectory()) continue;
      try {
        const saved = JSON.parse(await readFile(join(runDir, pattern.name, version.name, 'judge.json'), 'utf8')) as JudgeRecord;
        records.push(saved);
      } catch {
        // A version without a judge.json was not judged (an error or the cost stop).
      }
    }
  }
  const marks = marksFileSchema.parse(JSON.parse(await readFile(MARKS_FILE, 'utf8'))).marks;
  const agreement = agreementReport(records, marks, runStamp);
  let file = join(runDir, 'report.md');
  try {
    await writeFile(file, agreement.markdown, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    file = join(runDir, `report-${new Date().toISOString().replace(/:/g, '-')}.md`);
    await writeFile(file, agreement.markdown, { encoding: 'utf8', flag: 'wx' });
  }
  console.log(agreement.markdown.split('\n').slice(-3).join('\n'));
  return file;
}

async function versionsToJudge(options: Options): Promise<Array<{ patternId: string; versionId: string }>> {
  const list = await getJson<GalleryList>(`${options.host}/api/gallery`);
  return list.patterns
    .filter((pattern) => options.target === 'all' || pattern.id === options.target)
    .flatMap((pattern) => pattern.versions.filter((version) => version.ok && (options.version === null || version.id === options.version)).map((version) => ({ patternId: pattern.id, versionId: version.id })));
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  if (options.report) {
    console.log(`Report kept in ${await writeReport(join(RUNS_DIR, options.report), options.report)}`);
    return 0;
  }
  const todo = await versionsToJudge(options);
  if (todo.length === 0) {
    console.log('No version to judge: check the pattern id and --version.');
    return 1;
  }
  const runStamp = new Date().toISOString().replace(/:/g, '-');
  const runDir = join(RUNS_DIR, runStamp);
  await mkdir(RUNS_DIR, { recursive: true });
  await mkdir(runDir);
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? DEFAULT_CHROME, headless: true });
  let spent = 0;
  let isFailed = false;
  try {
    const page = await browser.newPage();
    for (const { patternId, versionId } of todo) {
      if (spent >= options.maxCost) {
        console.log(`Stopped: the cost of ${spent.toFixed(4)} USD reached --max-cost ${options.maxCost}. Not judged: ${patternId} ${versionId} and the ones after it.`);
        break;
      }
      const query = new URLSearchParams({ pattern: patternId, version: versionId });
      const { project } = await getJson<GalleryVersionAnswer>(`${options.host}/api/gallery/version?${query.toString()}`);
      const stills = judgeStills(project as Project);
      const size = stillSize(project as Project);
      await page.setViewport({ ...size, deviceScaleFactor: 1 });
      const dir = join(runDir, patternId, versionId);
      await mkdir(dir, { recursive: true });
      const images: Array<{ label: string; pngBase64: string }> = [];
      for (const [index, still] of stills.entries()) {
        await page.goto(`${options.host}/lab/gallery/still?${query.toString()}&t=${still.time}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('[data-ready="true"]', { timeout: READY_TIMEOUT_MS });
        await page.addStyleTag({ content: HIDE_DEV_BADGE });
        const png = (await page.screenshot({ type: 'png', clip: { x: 0, y: 0, ...size } })) as Uint8Array;
        const buffer = Buffer.from(png);
        await writeFile(join(dir, `${String(index + 1).padStart(2, '0')}-${slugOf(still.label)}.png`), buffer);
        images.push({ label: still.label, pngBase64: buffer.toString('base64') });
      }
      const started = Date.now();
      const { status, data } = await postJson(new URL(options.host), '/api/judge', { patternId, versionId, provider: options.provider, model: options.model, images });
      if (status !== 200) {
        console.log(`${patternId} ${versionId}: the server answered ${status}: ${(data as { error?: string }).error ?? 'no message'}`);
        isFailed = true;
        break;
      }
      const result = data as JudgeResponse;
      spent += result.costUsd ?? 0;
      const record: JudgeRecord = { patternId, versionId, verdict: result.answer.verdict, summary: result.answer.summary, issueCount: result.answer.issues.length, model: result.model, costUsd: result.costUsd, seconds: result.seconds };
      await writeFile(join(dir, 'judge.json'), JSON.stringify({ ...record, provider: result.provider, calls: result.calls, stills: stills.map((still) => still.label), answer: result.answer }, null, 2), { encoding: 'utf8', flag: 'wx' });
      const scores = result.answer.scores ? ` [${Object.entries(result.answer.scores).map(([name, { score }]) => `${name} ${score}`).join(', ')}]` : '';
      console.log(`${patternId} ${versionId}: ${result.answer.verdict}${scores} - ${result.answer.issues.length} issues - ${result.seconds} s - ${result.costUsd ?? 'unknown'} USD (total ${spent.toFixed(4)}) - ${((Date.now() - started) / 1000).toFixed(1)} s round trip`);
    }
  } finally {
    await browser.close();
  }
  console.log(`Report kept in ${await writeReport(runDir, runStamp)}`);
  console.log(`Run folder: ${runDir}`);
  return isFailed ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.log(error instanceof Error ? error.message : String(error));
    process.exit(1);
  },
);
