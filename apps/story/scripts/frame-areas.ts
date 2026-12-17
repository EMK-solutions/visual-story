/**
 * Compiles the hand-written spec v3 answers of the reference set (`frame-areas/<id>.answer.json`) into
 * the project files the player shows (`frame-areas/<id>.project.json`), and prints the faults of each.
 * Run: `pnpm --silent --filter @visual-flow/story exec tsx scripts/frame-areas.ts [id …]`.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAME_AREA_IDS, type FrameAreaId } from '../src/components/frame-area-demos';
import { compileFrameAreaStory, frameAreasDir } from '../src/lib/server/frame-areas';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const isFrameAreaId = (id: string): id is FrameAreaId => (FRAME_AREA_IDS as readonly string[]).includes(id);

async function main(): Promise<number> {
  const asked = process.argv.slice(2);
  const unknown = asked.filter((id) => !isFrameAreaId(id));
  if (unknown.length > 0) {
    process.stdout.write(`Unknown story: ${unknown.join(', ')}. The stories are ${FRAME_AREA_IDS.join(', ')}.\n`);
    return 1;
  }
  const ids = asked.length > 0 ? asked.filter(isFrameAreaId) : [...FRAME_AREA_IDS];
  let failed = false;
  for (const id of ids) {
    const { project, faults } = await compileFrameAreaStory(id, ROOT);
    if (project) writeFileSync(join(frameAreasDir(ROOT), `${id}.project.json`), `${JSON.stringify(project, null, 2)}\n`);
    if (project && faults.length === 0) process.stdout.write(`${id}: ok\n`);
    else {
      failed = true;
      process.stdout.write(`${id}:${project ? '' : ' no project'}\n${faults.map((fault) => `  ${fault}\n`).join('')}`);
    }
  }
  return failed ? 1 : 0;
}

main().then((code) => process.exit(code));
