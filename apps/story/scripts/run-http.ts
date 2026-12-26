/** Shared by the runners that ask the running story dev server for a model answer. */
import { readFile, writeFile } from 'node:fs/promises';
import { request } from 'node:http';

/** POST JSON with node:http, so a slow model is not cut off by fetch's header timeout. */
export function postJson<Answer extends { error?: string }>(host: URL, path: string, body: unknown): Promise<{ status: number; data: Answer }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = request(
      { hostname: host.hostname, port: host.port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 0 },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data: Answer;
          try {
            data = JSON.parse(text) as Answer;
          } catch {
            data = { error: text.slice(0, 300) } as Answer;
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

/** Writes a file that must not exist yet. Returns false when it does. */
export async function writeNew(file: string, text: string): Promise<boolean> {
  try {
    await writeFile(file, text, { encoding: 'utf8', flag: 'wx' });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

function unknownFlag(name: string, known: readonly string[]): string {
  const [flag = '', ...value] = name.split('=');
  if (value.length > 0 && known.includes(flag)) return `Write "--${flag} ${value.join('=')}", not "--${name}".`;
  return `Unknown flag "--${name}": the flags are ${known.map((each) => `--${each}`).join(', ')}.`;
}

export const slugOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Flags with a value (`--name value`), bare switches, and positional arguments. With `valued`, the names of the flags
 * that take a value, any other flag is refused: a misspelt one, or `--name=value`, would be ignored without a word.
 */
export function parseFlags(argv: readonly string[], switches: readonly string[], valued?: readonly string[]): { values: Map<string, string>; on: Set<string>; positional: string[] } {
  const values = new Map<string, string>();
  const on = new Set<string>();
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg.startsWith('--') && switches.includes(arg.slice(2))) on.add(arg.slice(2));
    else if (arg.startsWith('--')) {
      const name = arg.slice(2);
      if (valued !== undefined && !valued.includes(name)) throw new Error(unknownFlag(name, [...switches, ...valued]));
      values.set(name, argv[++index] ?? '');
    }
    else positional.push(arg);
  }
  return { values, on, positional };
}

/** The earlier answer and the judge's issues as notes, one line each. */
export async function reviseFrom(runFile: string, judgeFile: string): Promise<{ answer: string; notes: string }> {
  const run = JSON.parse(await readFile(runFile, 'utf8')) as { answer?: unknown };
  if (typeof run.answer !== 'string') throw new Error(`${runFile} has no answer`);
  const judged = JSON.parse(await readFile(judgeFile, 'utf8')) as { answer?: { summary?: string; issues?: Array<{ still: string; note: string; severity: string }> } };
  const answer = judged.answer;
  if (!answer?.issues) throw new Error(`${judgeFile} has no judge answer`);
  const notes = [answer.summary ?? '', ...answer.issues.map((issue) => `- ${issue.still} (${issue.severity}): ${issue.note}`)].join('\n');
  return { answer: run.answer, notes };
}
