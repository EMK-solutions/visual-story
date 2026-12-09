/**
 * Parse and validate the animation use-case catalogue
 * (`docs/product-modules/story/use-cases/`). Pure functions over file text, no
 * Node APIs, so tests can call them; `scripts/check-use-cases.ts` does the I/O.
 */

export type Severity = 'error' | 'warning';

export interface Issue {
  file: string;
  line: number;
  id?: string;
  severity: Severity;
  message: string;
}

export interface FieldValue {
  value: string;
  line: number;
}

export interface UseCase {
  id: string;
  code: string;
  title: string;
  file: string;
  line: number;
  /** The `## ` section the use case sits in: its sub-category. */
  section?: string;
  fields: Map<string, FieldValue>;
  paragraphs: Set<string>;
}

export interface Category {
  code: string;
  name: string;
  file: string;
}

/** What the catalogue is checked against: the README, the roadmap and the engine. */
export interface CatalogueContext {
  categories: Category[];
  labels: Set<string>;
  verbs: Set<string>;
  kinds: Set<string>;
  fixtures: Set<string>;
  milestones: Set<string>;
  scriptIds: Set<string>;
  fileExists: (repoPath: string) => boolean;
}

export const FIELDS = [
  'Summary', 'Stage', 'Sub-category', 'Labels', 'Proposed', 'Engine', 'Frequency',
  'Complexity', 'Milestone', 'Verbs', 'Options', 'Elements', 'Demo', 'Gaps',
] as const;

const BASE_REQUIRED = ['Summary', 'Stage', 'Proposed', 'Engine', 'Frequency', 'Complexity', 'Milestone'];
const DEFINED_REQUIRED = [...BASE_REQUIRED, 'Labels', 'Elements', 'Demo'];
const DEFINED_PARAGRAPHS = ['Audience sees', 'Author says'];
const PARAGRAPHS = [...DEFINED_PARAGRAPHS, 'Variants', 'Avoid', 'Script sketch'];

const ENUMS: Record<string, readonly string[]> = {
  Engine: ['Supported', 'Partial', 'NotYet'],
  Frequency: ['High', 'Medium', 'Low'],
  Complexity: ['S', 'M', 'L'],
};

const HEADING = /^### (UC-([A-Z]+)-(\d{3})): (.+)$/;
const ROW = /^\|\s*([^|]+?)\s*\|\s*(.*?)\s*\|\s*$/;
const PARAGRAPH = /^\*\*([^*:]+):\*\*/;
const STAGE = /^(Proposed|(Confirmed|Defined|Rejected) \(([^,()]+), (\d{4}-\d{2}-\d{2})\))$/;
const PROPOSED = /^[A-Za-z][A-Za-z .]*, \d{4}-\d{2}-\d{2}$/;
const NONE = new Set(['—', '-', '']);

/** Strip backticks and split a comma-separated field into values. */
export function listValues(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.replace(/`/g, '').trim())
    .filter((part) => !NONE.has(part));
}

function plain(value: string): string {
  return value.replace(/`/g, '').trim();
}

/** The stage word of a use case (`Proposed`, `Confirmed`, `Defined`, `Rejected`), without who and when. */
export function stageOf(uc: UseCase): string {
  return plain(uc.fields.get('Stage')?.value ?? '').split(' ')[0];
}

/** GitHub-style heading anchor. */
export function slug(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ /g, '-');
}

interface ParseState {
  current?: UseCase;
  section?: string;
  inTable: boolean;
}

function parseLine(text: string, lineNo: number, file: string, state: ParseState, out: { cases: UseCase[]; issues: Issue[] }): void {
  if (text.startsWith('## ') || text.startsWith('# ')) {
    state.current = undefined;
    state.section = text.startsWith('## ') ? text.slice(3).trim() : undefined;
    return;
  }
  if (text.startsWith('### ')) {
    const match = HEADING.exec(text);
    if (!match) {
      out.issues.push({ file, line: lineNo, severity: 'error', message: `Heading is not "### UC-<CODE>-<NNN>: Title": ${text}` });
      state.current = undefined;
      return;
    }
    state.current = { id: match[1], code: match[2], title: match[4].trim(), file, line: lineNo, section: state.section, fields: new Map(), paragraphs: new Set() };
    state.inTable = true;
    out.cases.push(state.current);
    return;
  }
  const current = state.current;
  if (!current) return;
  const row = ROW.exec(text);
  if (row && state.inTable) {
    const [, key, value] = row;
    if (key === 'Field' || /^-+$/.test(key.replace(/:/g, ''))) return;
    if (current.fields.has(key)) out.issues.push({ file, line: lineNo, id: current.id, severity: 'error', message: `Duplicate field "${key}"` });
    current.fields.set(key, { value, line: lineNo });
    return;
  }
  if (text.trim() !== '') state.inTable = false;
  const paragraph = PARAGRAPH.exec(text);
  if (paragraph) current.paragraphs.add(paragraph[1].trim());
}

/** Read the use cases of one category file. */
export function parseCategoryFile(file: string, text: string): { cases: UseCase[]; issues: Issue[] } {
  const out = { cases: [] as UseCase[], issues: [] as Issue[] };
  const state: ParseState = { inTable: false };
  text.split(/\r?\n/).forEach((line, index) => parseLine(line, index + 1, file, state, out));
  return out;
}

function issue(uc: UseCase, message: string, line = uc.line, severity: Severity = 'error'): Issue {
  return { file: uc.file, line, id: uc.id, severity, message };
}

function checkShape(uc: UseCase, ctx: CatalogueContext): Issue[] {
  const issues: Issue[] = [];
  const category = ctx.categories.find((c) => c.code === uc.code);
  if (!category) issues.push(issue(uc, `Unknown category code "${uc.code}"`));
  else if (category.file !== uc.file.split('/').pop()) issues.push(issue(uc, `Code ${uc.code} belongs in ${category.file}`));
  for (const [key, field] of uc.fields) {
    if (!(FIELDS as readonly string[]).includes(key)) issues.push(issue(uc, `Unknown field "${key}"`, field.line));
  }
  const subCategory = uc.fields.get('Sub-category');
  if (subCategory && plain(subCategory.value) !== uc.section) {
    issues.push(issue(uc, `Sub-category "${plain(subCategory.value)}" does not match its section "${uc.section ?? ''}"`, subCategory.line));
  }
  const defined = stageOf(uc) === 'Defined';
  for (const key of defined ? DEFINED_REQUIRED : BASE_REQUIRED) {
    if (NONE.has(plain(uc.fields.get(key)?.value ?? '')) && !(key === 'Demo' && uc.fields.has('Demo'))) {
      issues.push(issue(uc, `Missing field "${key}"${defined ? ' (required for Defined)' : ''}`));
    }
  }
  if (defined) {
    for (const name of DEFINED_PARAGRAPHS) {
      if (!uc.paragraphs.has(name)) issues.push(issue(uc, `Missing paragraph "**${name}:**" (required for Defined)`));
    }
  }
  for (const name of uc.paragraphs) {
    if (!PARAGRAPHS.includes(name)) issues.push(issue(uc, `Unknown paragraph "**${name}:**"`));
  }
  return issues;
}

function checkValues(uc: UseCase, ctx: CatalogueContext): Issue[] {
  const issues: Issue[] = [];
  for (const [key, allowed] of Object.entries(ENUMS)) {
    const field = uc.fields.get(key);
    if (field && !allowed.includes(plain(field.value))) {
      issues.push(issue(uc, `${key} "${plain(field.value)}" is not one of ${allowed.join(', ')}`, field.line));
    }
  }
  const stage = uc.fields.get('Stage');
  if (stage && !STAGE.test(plain(stage.value))) {
    issues.push(issue(uc, 'Stage must be Proposed, or Confirmed/Defined/Rejected (<who>, <YYYY-MM-DD>)', stage.line));
  }
  const proposed = uc.fields.get('Proposed');
  if (proposed && !PROPOSED.test(plain(proposed.value))) issues.push(issue(uc, 'Proposed must be "<who>, <YYYY-MM-DD>"', proposed.line));
  const milestone = uc.fields.get('Milestone');
  if (milestone && !ctx.milestones.has(plain(milestone.value))) {
    issues.push(issue(uc, `Milestone "${plain(milestone.value)}" is not in the roadmap`, milestone.line));
  }
  const labels = uc.fields.get('Labels');
  for (const label of listValues(labels?.value ?? '')) {
    if (!ctx.labels.has(label)) issues.push(issue(uc, `Unknown label "${label}"`, labels?.line));
  }
  return issues;
}

function checkEngineRefs(uc: UseCase, ctx: CatalogueContext): Issue[] {
  const issues: Issue[] = [];
  const verbs = uc.fields.get('Verbs');
  for (const verb of listValues(verbs?.value ?? '')) {
    if (!ctx.verbs.has(verb)) issues.push(issue(uc, `Unknown verb "${verb}" (put planned verbs in Gaps)`, verbs?.line));
  }
  const elements = uc.fields.get('Elements');
  for (const kind of listValues(elements?.value ?? '')) {
    if (kind.startsWith('planned:')) {
      if (kind.length === 'planned:'.length) issues.push(issue(uc, 'Empty "planned:" element', elements?.line));
    } else if (!ctx.kinds.has(kind)) {
      issues.push(issue(uc, `Unknown element kind "${kind}" (prefix planned kinds with "planned:")`, elements?.line));
    }
  }
  const engine = plain(uc.fields.get('Engine')?.value ?? '');
  const hasRefs = listValues(verbs?.value ?? '').length + listValues(elements?.value ?? '').filter((k) => !k.startsWith('planned:')).length > 0;
  if (stageOf(uc) === 'Defined' && engine !== 'NotYet' && !hasRefs) issues.push(issue(uc, `${engine} needs at least one verb or built-in element`));
  if (engine !== 'Supported' && engine !== '' && NONE.has(plain(uc.fields.get('Gaps')?.value ?? ''))) {
    issues.push(issue(uc, `${engine} needs "Gaps": what is missing`));
  }
  return issues;
}

function checkDemoRef(ref: string, ctx: CatalogueContext): string | undefined {
  const colon = ref.indexOf(':');
  const kind = ref.slice(0, colon);
  const target = ref.slice(colon + 1);
  if (colon < 0) return `Demo "${ref}" must be script:<id>, fixture:<name> or file:<path>`;
  if (kind === 'script') return ctx.scriptIds.has(target) ? undefined : `No lab script "${target}" in apps/story/scripts`;
  if (kind === 'fixture') return ctx.fixtures.has(target) ? undefined : `"${target}" is not exported from story-core`;
  if (kind === 'file') return ctx.fileExists(target) ? undefined : `File "${target}" does not exist`;
  return `Unknown demo kind "${kind}"`;
}

function checkDemo(uc: UseCase, ctx: CatalogueContext): Issue[] {
  const demo = uc.fields.get('Demo');
  const refs = listValues(demo?.value ?? '');
  const issues = refs.flatMap((ref) => {
    const message = checkDemoRef(ref, ctx);
    return message ? [issue(uc, message, demo?.line)] : [];
  });
  const engine = plain(uc.fields.get('Engine')?.value ?? '');
  const frequency = plain(uc.fields.get('Frequency')?.value ?? '');
  if (engine === 'Supported' && frequency === 'High' && refs.length === 0) {
    issues.push(issue(uc, 'Supported and High frequency but no demo', uc.line, 'warning'));
  }
  return issues;
}

/** Every check on one use case. */
export function validateUseCase(uc: UseCase, ctx: CatalogueContext): Issue[] {
  return [...checkShape(uc, ctx), ...checkValues(uc, ctx), ...checkEngineRefs(uc, ctx), ...checkDemo(uc, ctx)];
}

/** IDs used more than once across the catalogue. */
export function duplicateIds(cases: UseCase[]): Issue[] {
  const seen = new Map<string, UseCase>();
  const issues: Issue[] = [];
  for (const uc of cases) {
    const first = seen.get(uc.id);
    if (first) issues.push(issue(uc, `Duplicate ID (first in ${first.file}:${first.line})`));
    else seen.set(uc.id, uc);
  }
  return issues;
}

/** Lab-script and file demos a use case points at, for compiling. */
export interface ScriptDemo {
  kind: 'script' | 'file';
  target: string;
}

export function scriptDemos(uc: UseCase): ScriptDemo[] {
  return listValues(uc.fields.get('Demo')?.value ?? '').flatMap((ref): ScriptDemo[] => {
    if (ref.startsWith('script:')) return [{ kind: 'script', target: ref.slice('script:'.length) }];
    if (ref.startsWith('file:') && ref.endsWith('.script.json')) return [{ kind: 'file', target: ref.slice('file:'.length) }];
    return [];
  });
}
