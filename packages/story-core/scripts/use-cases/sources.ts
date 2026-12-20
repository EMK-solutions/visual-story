/**
 * Read what the use-case catalogue is checked against out of file text: the
 * catalogue README (categories, labels), the roadmap (milestones) and the engine
 * source (verbs, element kinds, exports). Pure functions, no Node APIs.
 */
import { slug, stageOf, type Category, type UseCase } from './catalogue';

function section(text: string, heading: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start < 0) return '';
  const level = heading.split(' ')[0];
  const end = lines.findIndex((line, i) => i > start && /^#{1,6} /.test(line) && line.split(' ')[0].length <= level.length);
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

/** The Categories table of the catalogue README: `| CODE | Name | [file](./file) | … |`. */
export function parseCategories(readme: string): Category[] {
  const rows = section(readme, '### Categories').matchAll(/^\| ([A-Z]+) \| ([^|]+?) \| \[[^\]]*\]\(\.\/([^)]+)\) \|/gm);
  return [...rows].map(([, code, name, file]) => ({ code, name: name.trim(), file }));
}

/** The Labels table of the catalogue README: `` | `label` | meaning | ``. */
export function parseLabels(readme: string): Set<string> {
  return new Set([...section(readme, '### Labels').matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1]));
}

/** Milestone ids in the first column of the roadmap table. */
export function parseMilestones(roadmap: string): Set<string> {
  return new Set([...roadmap.matchAll(/^\| (MP?\d+|VS\d+|TS\d+|Later) \|/gm)].map((m) => m[1]));
}

/** Story-script verbs: the step literals in `verbs/script.ts` and `verbs/script-map-steps.ts`, plus the opening `start`. */
export function parseVerbs(scriptSource: string): Set<string> {
  const verbs = new Set([...scriptSource.matchAll(/verb: z\.literal\('([a-z-]+)'\)/g)].map((m) => m[1]));
  verbs.add('start');
  return verbs;
}

/** Element kinds of the `SlotContent` union in `content-types.ts`. */
export function parseKinds(typesSource: string): Set<string> {
  const start = typesSource.indexOf('export type SlotContent');
  if (start < 0) return new Set();
  const end = typesSource.indexOf(';\n\n', start);
  const body = typesSource.slice(start, end < 0 ? undefined : end);
  return new Set([...body.matchAll(/kind: '([a-z-]+)'/g)].map((m) => m[1]));
}

/** Value names exported by `src/index.ts` (`export { a, b as c } from …`). */
export function parseExports(indexSource: string): Set<string> {
  const names = new Set<string>();
  for (const [, list] of indexSource.matchAll(/export \{([^}]+)\} from/g)) {
    for (const part of list.split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

export const INDEX_START = '<!-- uc-index:start -->';
export const INDEX_END = '<!-- uc-index:end -->';

function plain(value: string | undefined): string {
  return (value ?? '').replace(/`/g, '').trim();
}

function demoCell(uc: UseCase): string {
  const demo = plain(uc.fields.get('Demo')?.value);
  return demo === '' || demo === '—' ? '—' : 'yes';
}

const STAGES = ['Proposed', 'Confirmed', 'Defined', 'Rejected'];
const ENGINES = ['Supported', 'Partial', 'NotYet'];

function countTable(cases: UseCase[], categories: Category[]): string[] {
  const lines = [
    `| Category | Use cases | ${[...STAGES, ...ENGINES].join(' | ')} |`,
    `|---|--:|${[...STAGES, ...ENGINES].map(() => '--:').join('|')}|`,
  ];
  for (const category of categories) {
    const own = cases.filter((uc) => uc.code === category.code);
    const stages = STAGES.map((stage) => own.filter((uc) => stageOf(uc) === stage).length);
    const engines = ENGINES.map((engine) => own.filter((uc) => plain(uc.fields.get('Engine')?.value) === engine).length);
    lines.push(`| ${category.name} | ${own.length} | ${[...stages, ...engines].join(' | ')} |`);
  }
  return lines;
}

/** The generated index: counts per category, then one row per use case. `criteria` is the number of acceptance criteria per use case id. */
export function buildIndex(cases: UseCase[], categories: Category[], criteria: ReadonlyMap<string, number> = new Map()): string {
  const order = new Map(categories.map((c, i) => [c.code, i]));
  const sorted = [...cases].sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99) || a.id.localeCompare(b.id));
  const rows = sorted.map((uc) => {
    const file = uc.file.split('/').pop();
    const field = (key: string) => plain(uc.fields.get(key)?.value);
    const link = `[${uc.id}](./${file}#${slug(`${uc.id}: ${uc.title}`)})`;
    const count = criteria.get(uc.id) ?? 0;
    const acceptance = count > 0 ? `[${count}](./acceptance/${file}#${uc.id.toLowerCase()})` : '—';
    return `| ${link} | ${uc.title} | ${stageOf(uc)} | ${field('Engine')} | ${field('Frequency')} | ${field('Complexity')} | ${field('Milestone')} | ${demoCell(uc)} | ${acceptance} |`;
  });
  return [
    ...countTable(cases, categories),
    '',
    '| ID | Use case | Stage | Engine | Frequency | Complexity | Milestone | Demo | Acceptance |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
  ].join('\n');
}

/** The index block currently in the README, or undefined if the markers are missing. */
export function currentIndex(readme: string): string | undefined {
  const start = readme.indexOf(INDEX_START);
  const end = readme.indexOf(INDEX_END);
  if (start < 0 || end < start) return undefined;
  return readme.slice(start + INDEX_START.length, end).replace(/\r\n/g, '\n').trim();
}

/** The README with its index block replaced. */
export function withIndex(readme: string, index: string): string {
  const start = readme.indexOf(INDEX_START);
  const end = readme.indexOf(INDEX_END);
  return `${readme.slice(0, start + INDEX_START.length)}\n${index}\n${readme.slice(end)}`;
}

/** Relative markdown link targets in a file, with their line numbers. */
export function relativeLinks(text: string): Array<{ target: string; line: number }> {
  const links: Array<{ target: string; line: number }> = [];
  text.split(/\r?\n/).forEach((line, index) => {
    for (const [, target] of line.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
      if (!/^[a-z]+:/i.test(target)) links.push({ target, line: index + 1 });
    }
  });
  return links;
}
