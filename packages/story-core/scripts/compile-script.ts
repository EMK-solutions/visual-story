/**
 * Compile a story script file and report the result, for an agent that writes
 * scripts by hand. With `--outline <file.outline.md>`, also check that the
 * script keeps the outline's sections and beats.
 * Usage: pnpm --filter @visual-flow/story-core compile-script <file> [--outline <outline>]
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ScriptError,
  compileScript,
  crowdedSnapshots,
  fontIssues,
  nameAdvice,
  offFrameConnectors,
  outlineShapeIssues,
  parseOutline,
  resolveTimeline,
  storylineOutline,
  type Project,
} from '../src/index';

const base = process.env.INIT_CWD ?? process.cwd();

function list(issues: string[]): string {
  return issues.map((issue) => `- ${issue}`).join('\n');
}

/** Issues from the outline check, or null when no outline was given. */
function outlineIssues(file: string | undefined, project: Project): string[] | null {
  if (!file) return null;
  const parsed = parseOutline(readFileSync(resolve(base, file), 'utf8'));
  return parsed.ok ? outlineShapeIssues(parsed.outline, project) : parsed.issues.map((issue) => `outline: ${issue}`);
}

function main(): number {
  const [file, flag, outlineFile] = process.argv.slice(2);
  if (!file || (flag !== undefined && (flag !== '--outline' || !outlineFile))) {
    process.stderr.write('Usage: compile-script <file.script.json> [--outline <file.outline.md>]\n');
    return 2;
  }
  const path = resolve(base, file);
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    process.stdout.write(`ERROR: cannot read JSON from ${path}: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  try {
    const project = compileScript(value);
    const shape = outlineIssues(outlineFile, project);
    if (shape && shape.length > 0) {
      process.stdout.write(`ERROR (outline):\n${list(shape)}\n`);
      return 1;
    }
    const outline = storylineOutline(project);
    const beats = outline.scenes.reduce((sum, scene) => sum + scene.beats.length, 0);
    const seconds = resolveTimeline(project).durationSeconds;
    const kept = shape ? ', matches the outline' : '';
    process.stdout.write(`OK: ${outline.scenes.length} scenes, ${beats} beats, ${outline.stops.length} stops, ${seconds.toFixed(1)} s${kept}\n`);
    const warnings = [...offFrameConnectors(project), ...crowdedSnapshots(project)];
    if (warnings.length > 0) process.stdout.write(`WARNING (design rules):\n${list(warnings)}\n`);
    const fontWarnings = fontIssues(project);
    if (fontWarnings.length > 0) process.stdout.write(`WARNING (font):\n${list(fontWarnings)}\n`);
    const advice = nameAdvice(project).map(({ message, suggestions }) => `${message}\n${suggestions.map(({ text }) => `  - ${text}`).join('\n')}`);
    if (advice.length > 0) process.stdout.write(`ADVICE (too many names at once):\n${list(advice)}\n`);
    return 0;
  } catch (error) {
    const issues = error instanceof ScriptError ? error.issues : [error instanceof Error ? error.message : String(error)];
    process.stdout.write(`ERROR:\n${list(issues)}\n`);
    return 1;
  }
}

process.exitCode = main();
