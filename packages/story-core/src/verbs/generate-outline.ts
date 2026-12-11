import { z } from 'zod';
import {
  MAX_BEATS_PER_SECTION,
  checkOutline,
  formatOutline,
  parseOutline,
  type AuthoringOutline,
  type OutlineItem,
  type OutlineSection,
} from '../authoring-outline';
import { TONE_ROLES } from '../types';
import { stripFence, type ChatFn, type ChatMessage } from './generate';

/**
 * Authoring step 2 from free text: a person describes the story in their own
 * words (the brief), a model drafts an outline, and the person edits it in the
 * outline format. The model answers in JSON, so it never has to get the text
 * syntax right; `formatOutline` turns the accepted draft into that text.
 */

const MAX_ITEMS_PER_SECTION = 7;
/** Characters the outline text uses as syntax, so labels and lines must not hold them. */
const SYNTAX_CHARS = /[(),←·|#]/;

type Optionality = <T extends z.ZodType>(schema: T) => z.ZodType<z.output<T> | null | undefined>;

/**
 * The draft's shape. `optional` decides how a field may be left out: the checker
 * accepts a missing field or null; the schema a model decodes against requires
 * every field and allows null, because constrained decoding tends to skip
 * optional fields altogether (a focus or the audience would never appear).
 */
function draftSchema(optional: Optionality) {
  const item = z.object({
    label: z.string().min(1).max(40),
    icon: optional(z.string().max(40)),
    tone: optional(z.enum(TONE_ROLES as [string, ...string[]])),
  });
  const section = z.object({
    title: z.string().min(1).max(60),
    main: optional(item),
    focus: optional(z.string().max(40)),
    items: z.array(item).max(MAX_ITEMS_PER_SECTION),
    hint: optional(z.enum(['zoom', 'travel'])),
    say: z.array(z.string().min(1).max(240)).min(1).max(MAX_BEATS_PER_SECTION),
  });
  return z.object({
    title: z.string().min(1).max(80),
    audience: optional(z.string().max(80)),
    lengthSeconds: optional(z.number().int().min(10).max(1800)),
    takeaway: optional(z.string().max(160)),
    sections: z.array(section).min(1).max(12),
  });
}

export const outlineDraftSchema = draftSchema((schema) => schema.nullish());

/** The draft's JSON Schema, for models that constrain their output to one. Every field is required; null means "none". */
export function outlineDraftJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(
    draftSchema((schema) => schema.nullable()),
    { unrepresentable: 'any' },
  ) as Record<string, unknown>;
}

export interface GenerateOutlineOptions {
  /** The person's description of the story, in their words. */
  brief: string;
  /** The outline authoring guide, sent as the system prompt. */
  guide: string;
  chat: ChatFn;
  /** First try plus retries. Omitted means 3. */
  maxAttempts?: number;
  /** Receives `lucide:<name>`. */
  isKnownIcon?: (icon: string) => boolean;
}

export interface GenerateOutlineResult {
  ok: boolean;
  attempts: number;
  /** Present when `ok`. */
  outline?: AuthoringOutline;
  /** The last draft as outline text, when it had the right shape; null otherwise. */
  text: string | null;
  /** The last attempt's issues. Empty when `ok`. */
  issues: string[];
}

const DEFAULT_ATTEMPTS = 3;

export async function generateOutline(options: GenerateOutlineOptions): Promise<GenerateOutlineResult> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: `Brief:\n${options.brief.trim()}` },
  ];
  let last: GenerateOutlineResult = { ok: false, attempts: 0, text: null, issues: ['The model was not called'] };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    last = { ...checkOutlineDraft(reply, options.isKnownIcon), attempts: attempt };
    if (last.ok) return last;
    messages.push(
      { role: 'assistant', content: reply },
      {
        role: 'user',
        content: `That outline has issues:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\nFix only what these messages name, and return the whole corrected outline as JSON.`,
      },
    );
  }
  return last;
}

/** Parse the reply, check its shape and content, and render it as outline text. */
export function checkOutlineDraft(reply: string, isKnownIcon?: (icon: string) => boolean): Omit<GenerateOutlineResult, 'attempts'> {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return { ok: false, text: null, issues: ['The reply is not valid JSON. Return one JSON object and nothing else.'] };
  }
  const shape = outlineDraftSchema.safeParse(json);
  if (!shape.success) {
    return { ok: false, text: null, issues: shape.error.issues.map((issue) => `${issue.path.join('.') || 'outline'}: ${issue.message}`) };
  }
  const outline = normalise(shape.data);
  const text = formatOutline(outline);
  const issues = [...syntaxIssues(outline), ...contentIssues(outline), ...checkOutline(outline, isKnownIcon ? { isKnownIcon } : {})];
  if (issues.length > 0) return { ok: false, text, issues };
  // The text is what the person edits; make sure it reads back as the same outline.
  const reread = parseOutline(text);
  return reread.ok ? { ok: true, outline: reread.outline, text, issues: [] } : { ok: false, text, issues: reread.issues };
}

type Draft = z.infer<typeof outlineDraftSchema>;
type DraftItem = NonNullable<Draft['sections'][number]['main']>;

function normalise(draft: Draft): AuthoringOutline {
  return {
    title: draft.title.trim(),
    ...(draft.audience?.trim() ? { audience: draft.audience.trim() } : {}),
    ...(draft.lengthSeconds != null ? { lengthSeconds: draft.lengthSeconds } : {}),
    ...(draft.takeaway?.trim() ? { takeaway: draft.takeaway.trim() } : {}),
    sections: draft.sections.map(
      (section): OutlineSection => ({
        title: section.title.trim(),
        ...(section.main ? { main: toItem(section.main) } : {}),
        ...(section.focus?.trim() ? { focus: section.focus.trim() } : {}),
        items: section.items.map(toItem),
        ...(section.hint ? { hint: section.hint } : {}),
        say: section.say.map((line) => line.trim()).filter((line) => line !== ''),
      }),
    ),
  };
}

function toItem(item: DraftItem): OutlineItem {
  const icon = item.icon?.trim().toLowerCase();
  const tone = TONE_ROLES.find((role) => role === item.tone);
  return {
    label: item.label.trim(),
    ...(icon ? { icon: icon.includes(':') ? icon : `lucide:${icon}` } : {}),
    ...(tone ? { tone } : {}),
  };
}

function syntaxIssues(outline: AuthoringOutline): string[] {
  const fields: [string, string | undefined][] = [
    ['title', outline.title],
    ['audience', outline.audience],
    ['takeaway', outline.takeaway],
  ];
  outline.sections.forEach((section, index) => {
    const at = `sections.${index}`;
    fields.push([`${at}.title`, section.title], [`${at}.focus`, section.focus]);
    if (section.main) fields.push([`${at}.main.label`, section.main.label]);
    section.items.forEach((item, itemIndex) => fields.push([`${at}.items.${itemIndex}.label`, item.label]));
  });
  const issues = fields
    .filter(([, value]) => value !== undefined && SYNTAX_CHARS.test(value))
    .map(([path, value]) => `${path}: "${value}" may not contain ( ) , ← · | or #; reword it`);
  outline.sections.forEach((section, index) =>
    section.say.forEach((line, lineIndex) => {
      if (line.includes('←')) issues.push(`sections.${index}.say.${lineIndex}: remove the "←"`);
    }),
  );
  return issues;
}

function contentIssues(outline: AuthoringOutline): string[] {
  const issues: string[] = [];
  const labels = new Set<string>();
  outline.sections.forEach((section, index) => {
    const at = `sections.${index} ("${section.title}")`;
    if (!section.main && !section.focus && section.items.length === 0) {
      issues.push(`${at}: give it a main item, items, or a focus on an earlier item`);
    }
    if (section.main && section.focus) issues.push(`${at}: use either main or focus, not both`);
    if (section.main && section.items.length === 0) issues.push(`${at}: a main item needs items that explain it`);
    for (const item of section.main ? [section.main, ...section.items] : section.items) {
      const key = item.label.toLowerCase();
      if (labels.has(key)) issues.push(`${at}: "${item.label}" is already an item; use focus to come back to it`);
      labels.add(key);
    }
  });
  return issues;
}
