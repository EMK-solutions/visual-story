/**
 * The number a `look: stat` label holds, and how the player writes it. `parseStat` reads the
 * first number of a label (`12,400`, `1.2M`, `$5`, `14 min`, `2.1%`, `+8%`, `-3`, `3 of 5`);
 * what comes before it is the prefix, what comes after it the suffix.
 */

export interface ParsedStat {
  value: number;
  prefix?: string;
  suffix?: string;
  /** Digits after the decimal point. Omitted: none. */
  decimals?: number;
  /**
   * The label as written, when `formatStat` would write it in another way (`12 400`, or `2024`,
   * which the player writes as `2,024`). Then `value` is the last digit and `prefix` holds all
   * before it, so the number reads as written. It does not count up (`countsUp`).
   */
  text?: string;
}

/** What the player needs to write a number. */
export interface StatFormat {
  prefix?: string;
  suffix?: string;
  decimals?: number;
}

/** Thousands are grouped by a comma, a space or a no-break space; "12 400" is a number that the player writes as "12,400". */
const SEPARATOR = /[, \u00a0]/g;
const NUMBER = /(\d{1,3}(?:[, \u00a0]\d{3}(?!\d))+|\d+)(?:\.(\d+))?/;

/** A number as the player writes it: prefix, thousands separators, decimals, suffix. */
export function formatStat({ prefix = '', suffix = '', decimals = 0 }: StatFormat, value: number): string {
  const number = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${prefix}${number}${suffix}`;
}

/** The first number of a label, or undefined when it has none. */
export function parseStat(label: string): ParsedStat | undefined {
  const found = NUMBER.exec(label);
  if (!found) return undefined;
  const [token = '', whole = '', fraction] = found;
  const before = label.slice(0, found.index);
  const suffix = label.slice(found.index + token.length);
  // A minus is a sign at the start or after a mark, not the dash of `Top-5`.
  const isSigned = before.endsWith('-') && (before.length === 1 || /[^\p{L}\p{N}]/u.test(before.at(-2) ?? ''));
  const prefix = isSigned ? before.slice(0, -1) : before;
  const value = (isSigned ? -1 : 1) * Number(`${whole.replace(SEPARATOR, '')}${fraction !== undefined ? `.${fraction}` : ''}`);
  const parsed: ParsedStat = {
    value,
    ...(prefix ? { prefix } : {}),
    ...(suffix ? { suffix } : {}),
    ...(fraction !== undefined ? { decimals: fraction.length } : {}),
  };
  if (formatStat(parsed, value) === label) return parsed;
  const lead = `${before}${token.slice(0, -1)}`;
  return { value: Number(token.slice(-1)), prefix: lead, ...(suffix ? { suffix } : {}), text: label };
}
