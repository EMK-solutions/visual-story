/**
 * Compile a story script file and report the result, for an agent that writes
 * scripts by hand. Usage: pnpm --filter @visual-flow/story-core compile-script <file>
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ScriptError, compileScript, offFrameConnectors, resolveTimeline, storylineOutline } from '../src/index';

function main(): number {
  const file = process.argv[2];
  if (!file) {
    process.stderr.write('Usage: compile-script <file.script.json>\n');
    return 2;
  }
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    process.stdout.write(`ERROR: cannot read JSON from ${path}: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  try {
    const project = compileScript(value);
    const outline = storylineOutline(project);
    const beats = outline.scenes.reduce((sum, scene) => sum + scene.beats.length, 0);
    const seconds = resolveTimeline(project).durationSeconds;
    process.stdout.write(`OK: ${outline.scenes.length} scenes, ${beats} beats, ${outline.stops.length} stops, ${seconds.toFixed(1)} s\n`);
    const warnings = offFrameConnectors(project);
    if (warnings.length > 0) process.stdout.write(`WARNING (design rules):\n${warnings.map((issue) => `- ${issue}`).join('\n')}\n`);
    return 0;
  } catch (error) {
    const issues = error instanceof ScriptError ? error.issues : [error instanceof Error ? error.message : String(error)];
    process.stdout.write(`ERROR:\n${issues.map((issue) => `- ${issue}`).join('\n')}\n`);
    return 1;
  }
}

process.exitCode = main();
