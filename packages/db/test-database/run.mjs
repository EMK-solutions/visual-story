#!/usr/bin/env node
// Starts a database in a container of its own, runs the database tests, and removes the container.
// Docker chooses a free port of this computer, so the tests never meet a database that runs already.
// Further arguments go to Vitest, for example the name of one test file.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// Tag 17.11.0.006, the one of the Supabase CLI in the root package.json. Change both together.
const IMAGE =
  'public.ecr.aws/supabase/postgres@sha256:c141fd17ac6a76c4323e90b3aee8ff1a23d2e89e547c2b963cfadc309c079cc2';
/** The auth service makes this function at its start, and it does not run here. Its text is that of v2.197.0. */
const AUTH_JWT = `
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select
    coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
$$;
`;
const LABEL = 'visual-story-tests';
const PASSWORD = 'postgres';
const READY_SECONDS = 90;
const LOG_LINES = 20;
const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 };

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** An error whose message says enough, so no stack is printed. */
class RunError extends Error {}

const interruption = new AbortController();
for (const signal of Object.keys(SIGNAL_EXIT_CODES)) {
  process.on(signal, () => interruption.abort(signal));
}

/** Runs docker and returns its exit code and output. */
function docker(args, { input = '', showErrors = false } = {}) {
  return new Promise((resolve, reject) => {
    // Detached, so Ctrl+C in the terminal does not end docker before the id of the container is known.
    const child = spawn('docker', args, {
      detached: true,
      windowsHide: true,
      stdio: ['pipe', 'pipe', showErrors ? 'inherit' : 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (text) => (stdout += text));
    child.stderr?.setEncoding('utf8').on('data', (text) => (stderr += text));
    child.on('error', (error) =>
      reject(
        error.code === 'ENOENT'
          ? new RunError('The database tests need Docker, and the command docker is missing.')
          : error,
      ),
    );
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    // A command that ends before it reads its input closes the pipe. Its exit code says what went wrong.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

/** Without `--rm`, so the log of a container that ends at once can still be read. */
async function startContainer() {
  const { code, stdout } = await docker(
    [
      'run', '--detach', '--label', LABEL,
      '--env', `POSTGRES_PASSWORD=${PASSWORD}`,
      '--publish', '127.0.0.1::5432',
      IMAGE,
      'postgres', '-D', '/etc/postgresql', '-c', 'shared_preload_libraries=supautils,pg_stat_statements',
    ],
    { showErrors: true },
  );
  const id = stdout.trim();
  if (code === 0) return id;
  // Docker prints the id also when it made the container and could not start it.
  if (id !== '') await removeContainer(id);
  throw new RunError('Docker did not start the container. Is Docker running?');
}

/** Throws with the end of the log when the container has stopped, because the database then never answers. */
async function checkRunning(id) {
  const { code, stdout, stderr } = await docker(['inspect', '--format', '{{.State.Running}} {{.State.ExitCode}}', id]);
  if (code !== 0) throw new RunError(`The container cannot be read.\n${stderr}`);
  const [running, exitCode] = stdout.trim().split(' ');
  if (running === 'true') return;
  const log = await docker(['logs', '--tail', String(LOG_LINES), id]);
  throw new RunError(`The container stopped at its start with exit code ${exitCode}. The end of its log:\n${log.stdout}${log.stderr}`);
}

async function waitUntilReady(id) {
  const end = performance.now() + READY_SECONDS * 1000;
  while (performance.now() < end) {
    interruption.signal.throwIfAborted();
    // With -h, because the server also answers on its socket while it sets itself up.
    const { code } = await docker(['exec', id, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']);
    if (code === 0) return;
    await checkRunning(id);
    await sleep(200);
  }
  throw new RunError(`The database did not answer within ${READY_SECONDS} seconds.`);
}

async function readPort(id) {
  const { stdout, stderr } = await docker(['port', id, '5432/tcp']);
  const port = /^127\.0\.0\.1:(\d+)$/m.exec(stdout)?.[1];
  if (port === undefined) throw new RunError(`Docker named no port of the container.\n${stdout}${stderr}`);
  return port;
}

async function runSql(id, { user, database, input }) {
  const { code, stderr } = await docker(
    ['exec', '-i', id, 'psql', '-h', '127.0.0.1', '-U', user, '-d', database, '-v', 'ON_ERROR_STOP=1'],
    { input },
  );
  if (code !== 0) throw new RunError(`The template database was not created:\n${stderr}`);
}

/** The tests copy this database, because nobody may be connected to a database that is copied. */
async function createTemplate(id) {
  await runSql(id, { user: 'postgres', database: 'postgres', input: 'create database story_template template postgres;\n' });
  // The role of the auth service, because `postgres` may not add to its schema.
  await runSql(id, { user: 'supabase_auth_admin', database: 'story_template', input: AUTH_JWT });
}

/** The file that starts Vitest. Node runs it directly, because on Windows the command is a .cmd file. */
function vitestFile() {
  const manifest = createRequire(import.meta.url).resolve('vitest/package.json');
  return path.join(path.dirname(manifest), JSON.parse(readFileSync(manifest, 'utf8')).bin.vitest);
}

/** Runs the tests and returns their exit code. An interruption ends the wait at once. */
function runTests(port) {
  const args = [vitestFile(), 'run', '--config', 'test-database/vitest.config.ts', ...process.argv.slice(2)];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: packageDir,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, TEST_DATABASE_URL: `postgresql://postgres:${PASSWORD}@127.0.0.1:${port}/postgres` },
    });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
    interruption.signal.addEventListener('abort', () => {
      child.kill(interruption.signal.reason);
      reject(interruption.signal.reason);
    });
  });
}

/** Stops and deletes only the container with this id. */
async function removeContainer(id) {
  const { code, stderr } = await docker(['rm', '--force', '--volumes', id]);
  if (code === 0) return;
  // Printed and not thrown, so an earlier error is still shown.
  console.error(`The container was not removed. Remove it by hand: docker rm --force --volumes ${id}\n${stderr}`);
  process.exitCode = 1;
}

async function runAll() {
  const id = await startContainer();
  try {
    await waitUntilReady(id);
    const port = await readPort(id);
    await createTemplate(id);
    interruption.signal.throwIfAborted();
    process.exitCode = await runTests(port);
  } finally {
    await removeContainer(id);
  }
}

try {
  await runAll();
} catch (error) {
  if (!interruption.signal.aborted || error !== interruption.signal.reason) {
    console.error(error instanceof RunError ? error.message : error);
  }
  process.exitCode = 1;
}
// Ends also when a program that the tests started still holds the output open.
if (interruption.signal.aborted) process.exit(SIGNAL_EXIT_CODES[interruption.signal.reason]);
