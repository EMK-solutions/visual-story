/**
 * Assembles the hand-written answers of the growing boxes demos (player section *Patterns*, group *Containers*) (`src/lib/server/box-demos.ts`)
 * into the project files the player shows, and prints the checks' faults of each (design warnings are
 * kept: a Kanban board's short columns leave the bottom empty on purpose).
 * Run: `pnpm --silent --filter @visual-flow/story exec tsx scripts/box-demos.ts`.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleMixedProject } from '../src/lib/server/mixed-story';
import { boxDemos } from '../src/lib/server/box-demos';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'components', 'box-demos');

for (const demo of boxDemos()) {
  const segments = demo.words.map((text, index) => ({ id: `s${index + 1}`, text }));
  const assembled = assembleMixedProject(demo.answer, segments, demo.id);
  process.stdout.write(`${demo.id}: ${assembled.faults.length === 0 ? 'ok' : assembled.faults.join('\n  ')}\n`);
  // One free scene each: its own project, written even when the design checks warn.
  const project = assembled.parts[0]?.project;
  if (project) writeFileSync(join(OUT, `${demo.id}.project.json`), `${JSON.stringify(project, null, 2)}\n`);
}
