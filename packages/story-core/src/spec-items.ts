import type { SpecItem } from './storyboard-spec';
import { TONE_ROLES, type ToneRole } from './types';

/**
 * Item syntax of the spec text: `Label (icon, tone) [Sub (icon), Sub]`. A label
 * that holds a syntax character stands in double quotes: `"Faster, cheaper" (zap)`.
 */

/** `·` separates fields and needs a space on both sides, the others separate items and columns. */
export type Separator = ',' | '|' | '·';

const CLOSING: Readonly<Record<string, string>> = { '(': ')', '[': ']' };
/** Characters a label may only hold in quotes. A comma has its own rule: `10,000` needs none. */
const NEEDS_QUOTES = /[()[\]|—·]|^#|^none$/i;

/** Positions of the separators outside quotes, `( )` and `[ ]`. The comma of `10,000` separates nothing. */
export function separatorsIn(value: string, separator: Separator): number[] {
  const found: number[] = [];
  let depth = 0;
  let isQuoted = false;
  for (let index = 0; index < value.length; index += 1) {
    const char = value.charAt(index);
    if (char === '"') isQuoted = !isQuoted;
    else if (isQuoted) continue;
    else if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
    else if (char === separator && depth === 0 && isSeparator(value, index, separator)) found.push(index);
  }
  return found;
}

function isSeparator(value: string, index: number, separator: Separator): boolean {
  if (separator === ',') return !(/\d$/.test(value.slice(0, index)) && /^\d{3}(?!\d)/.test(value.slice(index + 1)));
  if (separator === '·') return /\s$/.test(value.slice(0, index)) && /^\s/.test(value.slice(index + 1));
  return true;
}

/** The trimmed parts between the separators that stand outside quotes, `( )` and `[ ]`. */
export function splitOutside(value: string, separator: Separator): string[] {
  const cuts = separatorsIn(value, separator);
  return [...cuts, value.length].map((end, index) => value.slice(index === 0 ? 0 : (cuts[index - 1] ?? 0) + 1, end).trim());
}

/** What is wrong with the quotes and brackets of a value, if anything. */
export function unclosedIssue(value: string): string | undefined {
  const open: string[] = [];
  let isQuoted = false;
  for (const char of value) {
    if (char === '"') isQuoted = !isQuoted;
    else if (isQuoted) continue;
    else if (CLOSING[char]) open.push(char);
    else if (open.length > 0 && char === CLOSING[open.at(-1) ?? '']) open.pop();
  }
  if (isQuoted) return `a quote (") in ${value} is not closed`;
  const bracket = open.at(-1);
  return bracket ? `a "${bracket}" in "${value}" has no "${CLOSING[bracket]}"` : undefined;
}

export type ItemResult = { item: SpecItem } | { issue: string };
export type ItemsResult = { items: SpecItem[] } | { issue: string };

/** Reads one item. Sub-items go one level deep. */
export function parseSpecItem(value: string, isSub = false): ItemResult {
  const unclosed = unclosedIssue(value);
  if (unclosed) return { issue: unclosed };
  const { rest, inside } = subItemsPart(value.trim());
  if (inside === undefined) return parseLabelPart(rest);
  if (isSub) return { issue: `"${rest}" is already a sub-item; sub-items go one level deep` };
  const own = parseLabelPart(rest);
  if ('issue' in own) return own;
  const subs = parseSpecItems(inside, true);
  if ('issue' in subs) return subs;
  return { item: { ...own.item, ...(subs.items.length > 0 ? { subItems: subs.items } : {}) } };
}

/** Reads a comma-separated list of items. Empty entries are dropped. */
export function parseSpecItems(value: string, areSubs = false): ItemsResult {
  const unclosed = unclosedIssue(value);
  if (unclosed) return { issue: unclosed };
  const results = splitOutside(value, ',').filter((part) => part !== '').map((part) => parseSpecItem(part, areSubs));
  const bad = results.find((result) => 'issue' in result);
  if (bad && 'issue' in bad) return bad;
  return { items: results.flatMap((result) => ('item' in result ? [result.item] : [])) };
}

/** Splits `Label (icon) [a, b]` before the last bracket pair, when the value ends in one. */
function subItemsPart(value: string): { rest: string; inside?: string } {
  if (!value.endsWith(']')) return { rest: value };
  let depth = 0;
  let isQuoted = false;
  for (let index = value.length - 1; index >= 0; index -= 1) {
    const char = value.charAt(index);
    if (char === '"') isQuoted = !isQuoted;
    else if (isQuoted) continue;
    else if (char === ']') depth += 1;
    else if (char === '[') {
      depth -= 1;
      if (depth === 0) return { rest: value.slice(0, index).trim(), inside: value.slice(index + 1, -1) };
    }
  }
  return { rest: value };
}

/** `Label (icon, tone)` or `"Label" (icon, tone)`. */
function parseLabelPart(value: string): ItemResult {
  const quoted = /^"([^"]*)"\s*(.*)$/.exec(value);
  const match = quoted ? /^()(?:\(([^)]*)\))?$/.exec(quoted[2] ?? '') : /^(.*?)\s*\(([^)]*)\)$/.exec(value);
  if (quoted && !match) return { issue: `"${quoted[2]}" after "${quoted[1]}" can't be read; write "Label" (icon, tone)` };
  const label = (quoted ? (quoted[1] ?? '') : (match?.[1] ?? value)).trim();
  if (label === '') return { issue: value === '' ? 'an item is empty; write Label (icon)' : `the item ${value} has no label; write Label (icon)` };
  return { item: { label, ...iconAndTone(match?.[2] ?? '') } };
}

/** `icon, tone` in any order. A bare icon name gets the `lucide:` prefix. */
function iconAndTone(value: string): Pick<SpecItem, 'icon' | 'tone'> {
  const names = value.split(',').map((part) => part.trim().replace(/^icon\s*:\s*/i, '')).filter((part) => part !== '');
  const toneOf = (name: string): ToneRole | undefined => TONE_ROLES.find((role) => role === name);
  const tone = names.flatMap((name) => toneOf(name) ?? []).at(-1);
  const icon = names.find((name) => !toneOf(name));
  return { ...(icon ? { icon: icon.includes(':') ? icon : `lucide:${icon}` } : {}), ...(tone ? { tone } : {}) };
}

/** The item as `parseSpecItem` reads it, with quotes only where they are needed. */
export function formatSpecItem(item: SpecItem): string {
  const icon = item.icon?.startsWith('lucide:') ? item.icon.slice('lucide:'.length) : item.icon;
  const extras = [icon, item.tone].filter(Boolean);
  const subs = item.subItems ?? [];
  return [
    formatLabel(item.label),
    ...(extras.length > 0 ? [`(${extras.join(', ')})`] : []),
    ...(subs.length > 0 ? [`[${subs.map(formatSpecItem).join(', ')}]`] : []),
  ].join(' ');
}

export function formatLabel(label: string): string {
  return NEEDS_QUOTES.test(label) || separatorsIn(label, ',').length > 0 ? `"${label}"` : label;
}
