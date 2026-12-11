import { TONE_ROLES, type ToneRole } from './types';

/**
 * The authoring outline: a story's skeleton in plain text, written by a person
 * before any layout or motion (authoring step 2). One section is one message and
 * becomes one scene; each `say` line becomes one beat. Not to be confused with
 * `storylineOutline` in `outline.ts`, which summarises a compiled project.
 *
 * ```
 * # Q4 platform plan
 * Audience: leadership · Length: 90 s
 * Takeaway: three pillars, payments first
 *
 * ## Three pillars
 * - main: Platform (layers)
 * - items: Payments (wallet), Search (search), Mobile (phone)
 * - say:
 *   - Our platform rests on three pillars.
 * ```
 */

export interface OutlineItem {
  label: string;
  /** `lucide:<name>`; a bare name in the text gets the prefix. */
  icon?: string;
  tone?: ToneRole;
}

/** A motion the author asks for; the agent picks the verb otherwise. */
export type OutlineHint = 'zoom' | 'travel';

export interface OutlineSection {
  title: string;
  main?: OutlineItem;
  /** The label of an item from an earlier section that this section moves on to. */
  focus?: string;
  items: OutlineItem[];
  hint?: OutlineHint;
  /** One sentence per beat. */
  say: string[];
}

export interface AuthoringOutline {
  title: string;
  audience?: string;
  lengthSeconds?: number;
  takeaway?: string;
  sections: OutlineSection[];
}

export type OutlineParseResult = { ok: true; outline: AuthoringOutline } | { ok: false; issues: string[] };

export interface ParseOutlineOptions {
  /** Rejects an icon the renderer cannot draw. Receives `lucide:<name>`. */
  isKnownIcon?: (icon: string) => boolean;
}

export const MAX_BEATS_PER_SECTION = 8;
const HINTS: readonly OutlineHint[] = ['zoom', 'travel'];

interface Draft {
  outline: AuthoringOutline;
  section: OutlineSection | null;
  inSay: boolean;
  issues: string[];
}

export function parseOutline(text: string, options: ParseOutlineOptions = {}): OutlineParseResult {
  const draft: Draft = { outline: { title: '', sections: [] }, section: null, inSay: false, issues: [] };
  text.split(/\r?\n/).forEach((raw, index) => parseLine(draft, stripNote(raw), index + 1));
  const issues = [...draft.issues, ...checkOutline(draft.outline, options)];
  return issues.length > 0 ? { ok: false, issues } : { ok: true, outline: draft.outline };
}

/** Drop a trailing `← note`, as the docs annotate examples. */
function stripNote(line: string): string {
  const arrow = line.indexOf('←');
  return (arrow >= 0 ? line.slice(0, arrow) : line).trimEnd();
}

function parseLine(draft: Draft, line: string, lineNo: number): void {
  const trimmed = line.trim();
  if (trimmed === '') return;
  if (trimmed.startsWith('## ')) {
    draft.section = { title: trimmed.slice(3).trim(), items: [], say: [] };
    draft.outline.sections.push(draft.section);
    draft.inSay = false;
    return;
  }
  if (trimmed.startsWith('# ')) {
    if (draft.outline.title) draft.issues.push(`line ${lineNo}: only one "# title" is allowed`);
    draft.outline.title = trimmed.slice(2).trim();
    return;
  }
  if (!draft.section) {
    parseHeaderLine(draft, trimmed, lineNo);
    return;
  }
  const indented = /^\s+[-*]\s/.test(line);
  if (draft.inSay && indented) {
    draft.section.say.push(trimmed.replace(/^[-*]\s+/, '').trim());
    return;
  }
  draft.inSay = false;
  parseSectionField(draft, draft.section, trimmed, lineNo);
}

/** `Audience: … · Length: … · Takeaway: …`, on one line or several. */
function parseHeaderLine(draft: Draft, line: string, lineNo: number): void {
  for (const part of line.split(/\s+[·|]\s+/)) {
    const match = /^([A-Za-z]+)\s*:\s*(.+)$/.exec(part.trim());
    const key = match?.[1]?.toLowerCase();
    const value = match?.[2]?.trim() ?? '';
    if (key === 'audience') draft.outline.audience = value;
    else if (key === 'takeaway') draft.outline.takeaway = value;
    else if (key === 'length') {
      const seconds = parseLength(value);
      if (seconds == null) draft.issues.push(`line ${lineNo}: length "${value}" is not like "90 s" or "2 min"`);
      else draft.outline.lengthSeconds = seconds;
    } else draft.issues.push(`line ${lineNo}: expected "Audience:", "Length:" or "Takeaway:" before the first "## section"`);
  }
}

export function parseLength(value: string): number | null {
  const clock = /^(\d+):(\d{2})$/.exec(value);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const match = /^(\d+(?:\.\d+)?)\s*(s|sec|seconds?|m|min|minutes?)?$/i.exec(value);
  if (!match) return null;
  const amount = Number(match[1]);
  return match[2] && match[2].toLowerCase().startsWith('m') ? Math.round(amount * 60) : amount;
}

function parseSectionField(draft: Draft, section: OutlineSection, line: string, lineNo: number): void {
  const match = /^[-*]\s+([a-z]+)\s*:\s*(.*)$/i.exec(line);
  if (!match) {
    draft.issues.push(`line ${lineNo}: expected "- main:", "- items:", "- focus:", "- hint:" or "- say:"`);
    return;
  }
  const key = (match[1] ?? '').toLowerCase();
  const value = (match[2] ?? '').trim();
  if (key === 'main') section.main = parseItem(value);
  else if (key === 'items') section.items.push(...splitItems(value).map(parseItem));
  else if (key === 'focus') section.focus = value;
  else if (key === 'hint') {
    const hint = HINTS.find((name) => name === value.toLowerCase());
    if (hint) section.hint = hint;
    else draft.issues.push(`line ${lineNo}: hint "${value}" is not one of ${HINTS.join(', ')}`);
  } else if (key === 'say') {
    draft.inSay = true;
    if (value) section.say.push(value);
  } else draft.issues.push(`line ${lineNo}: unknown field "${key}"`);
}

/** Split on commas that are outside parentheses. */
function splitItems(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part !== '');
}

/** `Fraud (shield, warning)`, `Platform (icon: layers)` or `Search`. */
export function parseItem(value: string): OutlineItem {
  const match = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(value);
  if (!match) return { label: value.trim() };
  const item: OutlineItem = { label: (match[1] ?? '').trim() };
  for (const token of (match[2] ?? '').split(',').map((part) => part.trim()).filter(Boolean)) {
    const bare = token.replace(/^icon\s*:\s*/i, '');
    const tone = TONE_ROLES.find((role) => role === bare);
    if (tone) item.tone = tone;
    else if (!item.icon) item.icon = bare.includes(':') ? bare : `lucide:${bare}`;
  }
  return item;
}

export function checkOutline(outline: AuthoringOutline, options: ParseOutlineOptions): string[] {
  const issues: string[] = [];
  if (!outline.title) issues.push('The outline needs a "# title" line');
  if (outline.sections.length === 0) issues.push('The outline needs at least one "## section"');
  const seen = new Set<string>();
  outline.sections.forEach((section, index) => {
    const where = `section ${index + 1} "${section.title}"`;
    if (section.say.length === 0) issues.push(`${where}: add a "- say:" list with one line per beat`);
    if (section.say.length > MAX_BEATS_PER_SECTION) {
      issues.push(`${where}: ${section.say.length} beats; split it, a section holds at most ${MAX_BEATS_PER_SECTION}`);
    }
    if (section.focus && !seen.has(section.focus.toLowerCase())) {
      issues.push(`${where}: focus "${section.focus}" is not an item of an earlier section`);
    }
    const items = section.main ? [section.main, ...section.items] : section.items;
    for (const item of items) {
      if (item.icon && options.isKnownIcon && !options.isKnownIcon(item.icon)) {
        issues.push(`${where}: icon "${item.icon.replace(/^lucide:/, '')}" of "${item.label}" does not exist`);
      }
    }
    items.forEach((item) => seen.add(item.label.toLowerCase()));
  });
  return issues;
}

/** The outline in a compact, normalised form for an authoring agent. */
export function outlineToPrompt(outline: AuthoringOutline): string {
  const head = [
    `# ${outline.title}`,
    ...(outline.audience ? [`Audience: ${outline.audience}`] : []),
    ...(outline.lengthSeconds ? [`Length: ${outline.lengthSeconds} s`] : []),
    ...(outline.takeaway ? [`Takeaway: ${outline.takeaway}`] : []),
  ];
  const sections = outline.sections.map((section, index) => sectionPrompt(section, index));
  return [...head, '', ...sections].join('\n');
}

function sectionPrompt(section: OutlineSection, index: number): string {
  const lines = [`## Section ${index + 1}: ${section.title} (${section.say.length} beats)`];
  if (section.main) lines.push(`- main: ${itemText(section.main)}`);
  if (section.focus) lines.push(`- focus: ${section.focus}`);
  if (section.items.length > 0) lines.push(`- items: ${section.items.map(itemText).join('; ')}`);
  if (section.hint) lines.push(`- hint: ${section.hint}`);
  lines.push('- say:', ...section.say.map((line, beat) => `  ${beat + 1}. ${line}`), '');
  return lines.join('\n');
}

function itemText(item: OutlineItem): string {
  const extras = [item.icon, item.tone ? `tone ${item.tone}` : undefined].filter(Boolean);
  return extras.length > 0 ? `${item.label} (${extras.join(', ')})` : item.label;
}

/** Beats per section, the shape a script made from this outline must have. */
export function outlineBeatCounts(outline: AuthoringOutline): number[] {
  return outline.sections.map((section) => section.say.length);
}

/**
 * The outline as the text `parseOutline` reads, so a drafted outline can be
 * shown and edited by hand. `parseOutline(formatOutline(o))` gives back `o`.
 */
export function formatOutline(outline: AuthoringOutline): string {
  const meta = [
    ...(outline.audience ? [`Audience: ${outline.audience}`] : []),
    ...(outline.lengthSeconds ? [`Length: ${Math.round(outline.lengthSeconds)} s`] : []),
  ];
  const head = [
    `# ${outline.title}`,
    ...(meta.length > 0 ? [meta.join(' · ')] : []),
    ...(outline.takeaway ? [`Takeaway: ${outline.takeaway}`] : []),
  ];
  return [...head, ...outline.sections.flatMap(formatSection)].join('\n').concat('\n');
}

function formatSection(section: OutlineSection): string[] {
  return [
    '',
    `## ${section.title}`,
    ...(section.main ? [`- main: ${formatItem(section.main)}`] : []),
    ...(section.focus ? [`- focus: ${section.focus}`] : []),
    ...(section.items.length > 0 ? [`- items: ${section.items.map(formatItem).join(', ')}`] : []),
    ...(section.hint ? [`- hint: ${section.hint}`] : []),
    '- say:',
    ...section.say.map((line) => `  - ${line}`),
  ];
}

function formatItem(item: OutlineItem): string {
  const icon = item.icon?.startsWith('lucide:') ? item.icon.slice('lucide:'.length) : item.icon;
  const extras = [icon, item.tone].filter(Boolean);
  return extras.length > 0 ? `${item.label} (${extras.join(', ')})` : item.label;
}
