/**
 * Parse and check the acceptance criteria of the use-case catalogue
 * (`docs/product-modules/story/use-cases/acceptance/`). One file per category,
 * one `### UC-<CODE>-<NNN>` section per case, plus `common.md` for criteria that
 * belong to no case. Pure functions over file text, no Node APIs, so tests can
 * call them; `scripts/check-use-cases.ts` does the I/O.
 */
import { listValues, slug, stageOf, type Issue, type UseCase } from './catalogue';

/** Categories whose Defined or Supported cases must carry criteria (an error elsewhere is a warning). */
export const STRICT_CATEGORIES: readonly string[] = ['MAP', 'VOICE'];

export const CHECKS = ['auto', 'eye'] as const;
export type CriterionCheck = (typeof CHECKS)[number];

export interface Criterion {
  id: string;
  text: string;
  check: string;
  file: string;
  line: number;
}

export interface AcceptanceSection {
  /** The use case this section is about, e.g. `UC-MAP-001`. */
  id: string;
  file: string;
  line: number;
  /** Target of the `Use case:` link, e.g. `../maps.md#uc-map-001-…`. */
  link?: string;
  /** Data set ids named after `Data:`; `undefined` when the line is missing, empty for `—`. */
  dataSets?: string[];
  criteria: Criterion[];
}

export interface AcceptanceContext {
  cases: readonly UseCase[];
  dataSets: ReadonlySet<string>;
  /** Names of the tests that run in `src/__tests__/acceptance/` (`testNames`). */
  testNames: readonly string[];
  strict?: readonly string[];
}

const SECTION = /^### (UC-([A-Z]+)-(\d{3}))\s*$/;
const CRITERION_ID = /^AC-([A-Z]+)-(\d{3})-([1-9]\d*)$/;
const COMMON_ID = /^AC-COMMON-([1-9]\d*)$/;
/** Anything that looks like a criterion ID, well formed or not. */
const ID_LIKE = /\bAC-[A-Z0-9]+-\d/i;
const LINK = /\[[^\]]*\]\(([^)\s]+)\)/;
const DATA = /\bData:\s*(.*?)\s*$/;

function cells(text: string): string[] | undefined {
  const line = text.trim();
  if (!line.startsWith('|')) return undefined;
  return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function isHeaderRow(row: string[]): boolean {
  return row[0] === 'ID' || row.every((cell) => /^:?-+:?$/.test(cell));
}

function readRow(row: string[], file: string, line: number, issues: Issue[]): Criterion | undefined {
  if (row.length !== 3) {
    issues.push({ file, line, severity: 'error', message: 'Criterion row must be "| ID | Criterion | Check |"' });
    return undefined;
  }
  const [id, text, check] = row.map((cell) => cell.replace(/`/g, ''));
  if (text === '') issues.push({ file, line, id, severity: 'error', message: 'Criterion has no text' });
  if (!(CHECKS as readonly string[]).includes(check)) {
    issues.push({ file, line, id, severity: 'error', message: `Check "${check}" is not one of ${CHECKS.join(', ')}` });
  }
  return { id, text, check, file, line };
}

/** A line that names a criterion ID but was not read as a criterion (no leading `|`, outside a section) would be lost in silence. */
function lostCriteria(file: string, text: string, criteria: readonly Criterion[], issues: readonly Issue[]): Issue[] {
  const known = new Set([...criteria, ...issues].map(({ line }) => line));
  return text.split(/\r?\n/).flatMap((raw, index) =>
    ID_LIKE.test(raw) && !known.has(index + 1)
      ? [{ file, line: index + 1, severity: 'error' as const, message: `Line holds a criterion ID but is not a criterion row of a section: ${raw.trim()}` }]
      : [],
  );
}

/** Read one category's acceptance file. */
export function parseAcceptanceFile(file: string, text: string): { sections: AcceptanceSection[]; issues: Issue[] } {
  const sections: AcceptanceSection[] = [];
  const issues: Issue[] = [];
  let current: AcceptanceSection | undefined;
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (/^#{1,2} /.test(raw)) {
      current = undefined;
      return;
    }
    if (raw.startsWith('### ')) {
      const match = SECTION.exec(raw);
      if (!match) {
        issues.push({ file, line, severity: 'error', message: `Heading is not "### UC-<CODE>-<NNN>": ${raw}` });
        current = undefined;
        return;
      }
      current = { id: match[1], file, line, criteria: [] };
      sections.push(current);
      return;
    }
    if (!current) return;
    if (raw.startsWith('Use case:') || raw.includes('Use case: [')) {
      current.link = LINK.exec(raw)?.[1];
      const data = DATA.exec(raw);
      if (data) current.dataSets = listValues(data[1]);
      return;
    }
    const row = cells(raw);
    if (!row || isHeaderRow(row)) return;
    const criterion = readRow(row, file, line, issues);
    if (criterion) current.criteria.push(criterion);
  });
  const lost = lostCriteria(file, text, sections.flatMap((s) => s.criteria), issues);
  return { sections, issues: [...issues, ...lost] };
}

/** Read `common.md`: criteria `AC-COMMON-<n>` that belong to no use case. `text` is `undefined` when the file is missing. */
export function parseCommonFile(file: string, text: string | undefined): { criteria: Criterion[]; issues: Issue[] } {
  if (text === undefined) return { criteria: [], issues: [{ file, line: 1, severity: 'error', message: 'File with the common criteria is missing' }] };
  const criteria: Criterion[] = [];
  const issues: Issue[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const row = cells(raw);
    if (!row || isHeaderRow(row)) return;
    const criterion = readRow(row, file, index + 1, issues);
    if (!criterion) return;
    if (!COMMON_ID.test(criterion.id)) {
      issues.push({ file, line: index + 1, id: criterion.id, severity: 'error', message: `Criterion ID must be AC-COMMON-<n>: ${criterion.id}` });
    }
    criteria.push(criterion);
  });
  if (criteria.length === 0) issues.push({ file, line: 1, severity: 'error', message: 'File has no common criteria' });
  return { criteria, issues: [...issues, ...lostCriteria(file, text, criteria, issues)] };
}

/**
 * True when `id` appears whole in a test name: `AC-MAP-001-1` is not in `AC-MAP-001-12`, nor in
 * `AC-MAP-001-1%i` or `AC-MAP-001-1$n`, where `it.each` puts a value right after it.
 */
export function hasTestFor(id: string, names: readonly string[]): boolean {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const whole = new RegExp(`(?<![A-Za-z0-9-])${escaped}(?![A-Za-z0-9%$-])`);
  return names.some((name) => whole.test(name));
}

function plainEngine(uc: UseCase): string {
  return (uc.fields.get('Engine')?.value ?? '').replace(/`/g, '').trim();
}

function base(path: string): string {
  return path.split('/').pop() ?? path;
}

function sectionIssue(section: AcceptanceSection, message: string): Issue {
  return { file: section.file, line: section.line, id: section.id, severity: 'error', message };
}

function checkLink(section: AcceptanceSection, uc: UseCase): Issue[] {
  if (!section.link) return [sectionIssue(section, `Missing "Use case: [title](../${base(uc.file)}#<anchor>)" line`)];
  const [path, anchor = ''] = section.link.split('#');
  const expected = slug(`${uc.id}: ${uc.title}`);
  if (base(path) !== base(uc.file)) return [sectionIssue(section, `Use case link points at ${base(path)}, the case is in ${base(uc.file)}`)];
  if (anchor !== expected) return [sectionIssue(section, `Use case link anchor "#${anchor}" should be "#${expected}"`)];
  return [];
}

function checkCriteria(section: AcceptanceSection, seen: Map<string, Criterion>): Issue[] {
  const issues: Issue[] = [];
  const [, , code, number] = SECTION.exec(`### ${section.id}`) ?? [];
  for (const criterion of section.criteria) {
    const match = CRITERION_ID.exec(criterion.id);
    const at = { file: criterion.file, line: criterion.line, id: criterion.id, severity: 'error' as const };
    if (!match || match[1] !== code || match[2] !== number) {
      issues.push({ ...at, message: `Criterion ID must be AC-${code}-${number}-<n>: ${criterion.id}` });
    }
    const first = seen.get(criterion.id);
    if (first) issues.push({ ...at, message: `Duplicate criterion ID (first in ${base(first.file)}:${first.line})` });
    else seen.set(criterion.id, criterion);
  }
  return issues;
}

function checkSection(section: AcceptanceSection, ctx: AcceptanceContext, seen: Map<string, Criterion>): Issue[] {
  const uc = ctx.cases.find((c) => c.id === section.id);
  if (!uc) return [sectionIssue(section, `Acceptance section for unknown use case ${section.id}`)];
  const issues = [...checkLink(section, uc), ...checkCriteria(section, seen)];
  if (base(section.file) !== base(uc.file)) issues.push(sectionIssue(section, `${section.id} belongs in acceptance/${base(uc.file)}`));
  if (section.dataSets === undefined) issues.push(sectionIssue(section, 'Missing "Data: `<data set>`" (write "Data: —" when the case has none)'));
  for (const dataSet of section.dataSets ?? []) {
    if (!ctx.dataSets.has(dataSet)) issues.push(sectionIssue(section, `Unknown data set "${dataSet}"`));
  }
  return issues;
}

function needsCriteria(uc: UseCase): boolean {
  return stageOf(uc) === 'Defined' || plainEngine(uc) === 'Supported';
}

function checkMissing(sections: AcceptanceSection[], ctx: AcceptanceContext): Issue[] {
  const strict = ctx.strict ?? STRICT_CATEGORIES;
  const withCriteria = new Set(sections.filter((s) => s.criteria.length > 0).map((s) => s.id));
  const missing = ctx.cases.filter((uc) => needsCriteria(uc) && !withCriteria.has(uc.id));
  const issues: Issue[] = missing
    .filter((uc) => strict.includes(uc.code))
    .map((uc) => ({ file: uc.file, line: uc.line, id: uc.id, severity: 'error' as const, message: `${stageOf(uc) === 'Defined' ? 'Defined' : 'Supported'} use case has no acceptance criteria` }));
  const lax = new Map<string, UseCase[]>();
  for (const uc of missing.filter((c) => !strict.includes(c.code))) lax.set(uc.code, [...(lax.get(uc.code) ?? []), uc]);
  for (const [code, list] of lax) {
    const total = ctx.cases.filter((uc) => uc.code === code).length;
    issues.push({ file: list[0].file, line: 1, severity: 'warning', message: `${code}: ${list.length} of ${total} use cases are Defined or Supported without acceptance criteria` });
  }
  return issues;
}

function checkTests(sections: AcceptanceSection[], common: Criterion[], ctx: AcceptanceContext): Issue[] {
  const strict = ctx.strict ?? STRICT_CATEGORIES;
  const issues: Issue[] = [];
  const supported = ctx.cases.filter((uc) => plainEngine(uc) === 'Supported');
  const missing = (criterion: Criterion): Issue => ({
    file: criterion.file, line: criterion.line, id: criterion.id, severity: 'error', message: `Auto criterion has no test named ${criterion.id}`,
  });
  for (const section of sections) {
    if (!supported.some((uc) => uc.id === section.id)) continue;
    for (const criterion of section.criteria) {
      if (criterion.check === 'auto' && !hasTestFor(criterion.id, ctx.testNames)) issues.push(missing(criterion));
    }
  }
  if (supported.some((uc) => strict.includes(uc.code))) {
    for (const criterion of common) {
      if (criterion.check === 'auto' && !hasTestFor(criterion.id, ctx.testNames)) issues.push(missing(criterion));
    }
  }
  return issues;
}

/** Every acceptance check across all sections and the common criteria. */
export function checkAcceptance(sections: AcceptanceSection[], common: Criterion[], ctx: AcceptanceContext): Issue[] {
  const seen = new Map<string, Criterion>(common.map((c) => [c.id, c]));
  const issues: Issue[] = [];
  const first = new Map<string, AcceptanceSection>();
  for (const section of sections) {
    const earlier = first.get(section.id);
    if (earlier) issues.push(sectionIssue(section, `Second acceptance section for ${section.id} (first at line ${earlier.line})`));
    else first.set(section.id, section);
    issues.push(...checkSection(section, ctx, seen));
  }
  return [...issues, ...checkMissing(sections, ctx), ...checkTests(sections, common, ctx)];
}

/** Criteria count per use case id, for the index. */
export function criteriaCounts(sections: AcceptanceSection[]): Map<string, number> {
  return new Map(sections.map((s) => [s.id, s.criteria.length]));
}
