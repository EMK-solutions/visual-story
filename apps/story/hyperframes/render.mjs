import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outputDir = path.join(here, 'output');
const outputFile = path.join(outputDir, 'four-cards.mp4');
const require = createRequire(import.meta.url);
const cli = require.resolve('hyperframes/package.json');
const bin = path.join(path.dirname(cli), 'bin', 'hyperframes.mjs');

await mkdir(outputDir, { recursive: true });

const child = spawn(
  process.execPath,
  [bin, 'render', '.', '-o', outputFile, '--fps', '30', '--quality', 'draft'],
  { cwd: here, stdio: 'inherit' },
);

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
