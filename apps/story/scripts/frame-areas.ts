/**
 * Compiles the hand-written spec v3 answers of the reference set (`frame-areas/<id>.answer.json`) and of the
 * speaker stories (`frame-areas/speaker/`) into the project files the player shows (`<id>.project.json` beside
 * them), and prints the faults of each. Without an id: all of them.
 * Run: `pnpm --silent --filter @visual-flow/story exec tsx scripts/frame-areas.ts [id …]`.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAME_AREA_IDS } from '../src/components/frame-area-demos';
import { SPEAKER_IDS, isHandAnswerId } from '../src/components/speaker-demos';
import { compileHandStory, handStoryDir } from '../src/lib/server/frame-areas';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALL_IDS = [...FRAME_AREA_IDS, ...SPEAKER_IDS];

async function main(): Promise<number> {
  const asked = process.argv.slice(2);
  const unknown = asked.filter((id) => !isHandAnswerId(id));
  if (unknown.length > 0) {
    process.stdout.write(`Unknown story: ${unknown.join(', ')}. The stories are ${ALL_IDS.join(', ')}.\n`);
    return 1;
  }
  const ids = asked.length > 0 ? asked.filter(isHandAnswerId) : ALL_IDS;
  let failed = false;
  for (const id of ids) {
    const { project, faults } = await compileHandStory(id, ROOT);
    if (project) writeFileSync(join(handStoryDir(id, ROOT), `${id}.project.json`), `${JSON.stringify(project, null, 2)}\n`);
    if (project && faults.length === 0) process.stdout.write(`${id}: ok\n`);
    else {
      failed = true;
      process.stdout.write(`${id}:${project ? '' : ' no project'}\n${faults.map((fault) => `  ${fault}\n`).join('')}`);
    }
  }
  return failed ? 1 : 0;
}

main().then((code) => process.exit(code));
