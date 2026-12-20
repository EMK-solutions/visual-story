/**
 * Check the animation use-case catalogue (docs/product-modules/story/use-cases)
 * against its README, the roadmap and the engine.
 *
 * Usage: pnpm --filter @visual-flow/story-core check-use-cases [--compile] [--write-index]
 *   --compile      also compile every lab script a use case names as its demo
 *   --write-index  regenerate the index in the catalogue README
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_SETS, ScriptError, compileScript } from '../src/index';
import {
  checkAcceptance,
  criteriaCounts,
  parseAcceptanceFile,
  parseCommonFile,
  type AcceptanceSection,
} from './use-cases/acceptance';
import {
  duplicateIds,
  parseCategoryFile,
  scriptDemos,
  validateUseCase,
  type CatalogueContext,
  type Issue,
  type UseCase,
} from './use-cases/catalogue';
import {
  buildIndex,
  currentIndex,
  parseCategories,
  parseExports,
  parseKinds,
  parseLabels,
  parseMilestones,
  parseVerbs,
  relativeLinks,
  withIndex,
} from './use-cases/sources';
import { readTestFile } from './use-cases/test-names';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CATALOGUE = join(ROOT, 'docs/product-modules/story/use-cases');
const README = join(CATALOGUE, 'README.md');
const ACCEPTANCE = join(CATALOGUE, 'acceptance');
const COMMON = join(ACCEPTANCE, 'common.md');
/** Only tests in this folder prove a criterion, so an ID in another test (the checker's own) never counts. */
const ACCEPTANCE_TESTS = join(ROOT, 'packages/story-core/src/__tests__/acceptance');
const SCRIPTS = join(ROOT, 'apps/story/scripts');
const CORE = join(ROOT, 'packages/story-core/src');

const read = (path: string) => readFileSync(path, 'utf8');
const repoPath = (path: string) => relative(ROOT, path).replace(/\\/g, '/');

function loadContext(readme: string): CatalogueContext {
  const scriptIds = new Set(
    readdirSync(SCRIPTS)
      .filter((name) => name.endsWith('.script.json'))
      .map((name) => name.slice(0, -'.script.json'.length)),
  );
  return {
    categories: parseCategories(readme),
    labels: parseLabels(readme),
    verbs: parseVerbs(['verbs/script.ts', 'verbs/script-map-steps.ts'].map((file) => read(join(CORE, file))).join('\n')),
    kinds: parseKinds(read(join(CORE, 'content-types.ts'))),
    fixtures: parseExports(read(join(CORE, 'index.ts'))),
    milestones: parseMilestones(read(join(ROOT, 'docs/product-modules/story/roadmap.md'))),
    scriptIds,
    fileExists: (path) => existsSync(join(ROOT, path)),
  };
}

function checkLinks(path: string, text: string): Issue[] {
  return relativeLinks(text)
    .filter((link) => !existsSync(resolve(dirname(path), link.target)))
    .map((link) => ({ file: repoPath(path), line: link.line, severity: 'error' as const, message: `Broken link "${link.target}"` }));
}

function compileDemos(cases: UseCase[]): Issue[] {
  const issues: Issue[] = [];
  const done = new Set<string>();
  for (const uc of cases) {
    for (const demo of scriptDemos(uc)) {
      const path = demo.kind === 'script' ? join(SCRIPTS, `${demo.target}.script.json`) : join(ROOT, demo.target);
      if (done.has(path) || !existsSync(path)) continue;
      done.add(path);
      try {
        compileScript(JSON.parse(read(path)));
      } catch (error) {
        const detail = error instanceof ScriptError ? error.issues.join('; ') : String(error);
        issues.push({ file: uc.file, line: uc.line, id: uc.id, severity: 'error', message: `Demo ${demo.target} does not compile: ${detail}` });
      }
    }
  }
  return issues;
}

function checkIndex(readme: string, cases: UseCase[], ctx: CatalogueContext, criteria: Map<string, number>, write: boolean): Issue[] {
  const index = buildIndex(cases, ctx.categories, criteria);
  const current = currentIndex(readme);
  if (current === undefined) return [{ file: repoPath(README), line: 1, severity: 'error', message: 'Index markers are missing' }];
  if (current === index) return [];
  if (write) {
    writeFileSync(README, withIndex(readme, index));
    process.stdout.write('Index written.\n');
    return [];
  }
  return [{ file: repoPath(README), line: 1, severity: 'error', message: 'Index is out of date: run with --write-index' }];
}

/** Test files in and below `dir`; none when the folder does not exist yet. */
function testFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return testFiles(path);
    return entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

/** Acceptance files: one per category, not the README, `_` files or `common.md`. */
function loadAcceptance(cases: UseCase[], ctx: CatalogueContext): { issues: Issue[]; counts: Map<string, number> } {
  const issues: Issue[] = [];
  const sections: AcceptanceSection[] = [];
  const files = existsSync(ACCEPTANCE) ? readdirSync(ACCEPTANCE).filter((n) => n.endsWith('.md') && n !== 'README.md' && n !== 'common.md' && !n.startsWith('_')) : [];
  for (const name of files) {
    const path = join(ACCEPTANCE, name);
    const text = read(path);
    const parsed = parseAcceptanceFile(repoPath(path), text);
    sections.push(...parsed.sections);
    issues.push(...parsed.issues, ...checkLinks(path, text));
    if (!ctx.categories.some((category) => category.file === name)) {
      issues.push({ file: repoPath(path), line: 1, severity: 'error', message: 'File is not in the README Categories table' });
    }
  }
  const common = parseCommonFile(repoPath(COMMON), existsSync(COMMON) ? read(COMMON) : undefined);
  issues.push(...common.issues);
  const names = testFiles(ACCEPTANCE_TESTS).flatMap((path) => {
    const { names: found, problem } = readTestFile(read(path));
    if (problem) issues.push({ file: repoPath(path), line: problem.line, severity: 'error', message: problem.message });
    return found;
  });
  issues.push(...checkAcceptance(sections, common.criteria, { cases, dataSets: new Set(DATA_SETS.map((set) => set.id)), testNames: names }));
  return { issues, counts: criteriaCounts(sections) };
}

function report(issues: Issue[], cases: UseCase[]): number {
  for (const item of issues) {
    const where = `${item.file}:${item.line}${item.id ? ` ${item.id}` : ''}`;
    process.stdout.write(`${item.severity === 'error' ? 'ERROR' : 'WARN '} ${where}: ${item.message}\n`);
  }
  const errors = issues.filter((item) => item.severity === 'error').length;
  const warnings = issues.length - errors;
  process.stdout.write(`${cases.length} use cases, ${errors} errors, ${warnings} warnings\n`);
  return errors > 0 ? 1 : 0;
}

function main(): number {
  const args = new Set(process.argv.slice(2));
  const readme = read(README);
  const ctx = loadContext(readme);
  const files = readdirSync(CATALOGUE).filter((name) => name.endsWith('.md') && name !== 'README.md' && !name.startsWith('_'));
  const issues: Issue[] = [];
  const cases: UseCase[] = [];
  for (const name of files) {
    const path = join(CATALOGUE, name);
    const text = read(path);
    const parsed = parseCategoryFile(repoPath(path), text);
    cases.push(...parsed.cases);
    issues.push(...parsed.issues, ...checkLinks(path, text));
    if (!ctx.categories.some((category) => category.file === name)) {
      issues.push({ file: repoPath(path), line: 1, severity: 'error', message: 'File is not in the README Categories table' });
    }
  }
  issues.push(...cases.flatMap((uc) => validateUseCase(uc, ctx)), ...duplicateIds(cases), ...checkLinks(README, readme));
  const acceptance = loadAcceptance(cases, ctx);
  issues.push(...acceptance.issues);
  if (args.has('--compile')) issues.push(...compileDemos(cases));
  issues.push(...checkIndex(readme, cases, ctx, acceptance.counts, args.has('--write-index')));
  return report(issues, cases);
}

process.exitCode = main();
