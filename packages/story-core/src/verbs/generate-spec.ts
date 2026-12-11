import { z } from 'zod';
import { PATTERNS } from '../patterns/catalogue';
import { SPEC_ARRANGES, SPEC_LOOKS, SPEC_SIZES, formatStoryboardSpec, parseStoryboardSpec, type SpecItem, type SpecKeySnapshot, type SpecLook, type StoryboardSpec } from '../storyboard-spec';
import { TONE_ROLES } from '../types';
import { compileStoryboardSpec } from './from-spec';
import { stripFence, type ChatFn, type ChatMessage } from './generate';

/**
 * Brief → storyboard spec. The model answers in JSON, so it never has to get the
 * text syntax right; the accepted draft is shown as spec text. A draft is
 * accepted only when it compiles: the check runs the same compiler the lab does.
 */

const MAX_SCENES = 3;
const MAX_SNAPSHOTS_PER_SCENE = 6;
const MAX_ITEMS = 8;
/** Looks the patterns can't draw. */
const NOT_IN_PATTERNS: readonly SpecLook[] = ['icon-label-left', 'box', 'container'];
/** Characters the spec text uses as syntax, so labels must not hold them. */
const SYNTAX_CHARS = /[(),|·#]/;

type Optionality = <T extends z.ZodType>(schema: T) => z.ZodType<z.output<T> | null | undefined>;

function draftSchema(optional: Optionality) {
  const names = PATTERNS.filter((pattern) => pattern.supported).map((pattern) => pattern.name) as [string, ...string[]];
  const item = z.object({
    label: z.string().min(1).max(40),
    icon: optional(z.string().max(40)),
    tone: optional(z.enum(TONE_ROLES as [string, ...string[]])),
  });
  const snapshot = z.object({
    name: z.string().min(1).max(40),
    pattern: z.enum(names),
    main: optional(item),
    items: z.array(item).max(MAX_ITEMS),
    columns: optional(z.array(z.array(item).max(MAX_ITEMS)).max(2)),
    look: optional(z.enum(SPEC_LOOKS.filter((look) => !NOT_IN_PATTERNS.includes(look)) as [string, ...string[]])),
    size: optional(z.enum(SPEC_SIZES as [string, ...string[]])),
    reveal: optional(z.enum(['together', 'one-by-one', 'typing'])),
    lines: optional(z.boolean()),
    arrange: optional(z.enum(SPEC_ARRANGES as [string, ...string[]])),
    say: z.array(z.string().min(1).max(240)).min(1).max(MAX_ITEMS + 1),
  });
  return z.object({
    title: z.string().min(1).max(80),
    style: optional(z.string().max(60)),
    lengthSeconds: optional(z.number().int().min(10).max(600)),
    scenes: z
      .array(z.object({ title: z.string().min(1).max(60), snapshots: z.array(snapshot).min(1).max(MAX_SNAPSHOTS_PER_SCENE) }))
      .min(1)
      .max(MAX_SCENES),
  });
}

export const specDraftSchema = draftSchema((schema) => schema.nullish());

/** The draft's JSON Schema for models that constrain output to one. Every field is required; null means "none". */
export function specDraftJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(
    draftSchema((schema) => schema.nullable()),
    { unrepresentable: 'any' },
  ) as Record<string, unknown>;
}

/** The revision reply: a whole draft, plus the notes (by key snapshot, `1.2`) it could not carry out and why. */
export function revisionDraftJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(draftSchema((schema) => schema.nullable()).extend({ notApplied: notAppliedSchema }), { unrepresentable: 'any' }) as Record<string, unknown>;
}

export const notAppliedSchema = z
  .array(z.object({ where: z.string().min(1).max(12), reason: z.string().min(1).max(300) }))
  .max(60);

export interface GenerateSpecOptions {
  brief: string;
  /** The storyboard spec guide, sent as the system prompt. */
  guide: string;
  chat: ChatFn;
  maxAttempts?: number;
  isKnownIcon?: (icon: string) => boolean;
}

export interface GenerateSpecResult {
  ok: boolean;
  attempts: number;
  spec?: StoryboardSpec;
  /** The last draft as spec text, when it had the right shape; null otherwise. */
  text: string | null;
  issues: string[];
}

const DEFAULT_ATTEMPTS = 3;

export async function generateStoryboardSpec(options: GenerateSpecOptions): Promise<GenerateSpecResult> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: `Brief:\n${options.brief.trim()}` },
  ];
  let last: GenerateSpecResult = { ok: false, attempts: 0, text: null, issues: ['The model was not called'] };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    last = { ...checkSpecDraft(reply, options.isKnownIcon), attempts: attempt };
    if (last.ok) return last;
    messages.push(
      { role: 'assistant', content: reply },
      {
        role: 'user',
        content: `That storyboard spec has issues:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\nFix only what these messages name, and return the whole corrected spec as JSON.`,
      },
    );
  }
  return last;
}

/** Parse the reply, check its shape, render it as spec text, and compile it. */
export function checkSpecDraft(reply: string, isKnownIcon?: (icon: string) => boolean): Omit<GenerateSpecResult, 'attempts'> {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return { ok: false, text: null, issues: ['The reply is not valid JSON. Return one JSON object and nothing else.'] };
  }
  const shape = specDraftSchema.safeParse(json);
  if (!shape.success) {
    return { ok: false, text: null, issues: shape.error.issues.map((issue) => `${issue.path.join('.') || 'spec'}: ${issue.message}`) };
  }
  const spec = normalise(shape.data);
  const text = formatStoryboardSpec(spec);
  const syntax = syntaxIssues(spec);
  if (syntax.length > 0) return { ok: false, text, issues: syntax };
  const reread = parseStoryboardSpec(text);
  if (!reread.ok) return { ok: false, text, issues: reread.issues };
  const compiled = compileStoryboardSpec(reread.spec, isKnownIcon ? { isKnownIcon } : {});
  return compiled.ok ? { ok: true, spec: reread.spec, text, issues: [] } : { ok: false, text, issues: compiled.issues };
}

type Draft = z.infer<typeof specDraftSchema>;
type DraftSnapshot = Draft['scenes'][number]['snapshots'][number];
type DraftItem = DraftSnapshot['items'][number];

function normalise(draft: Draft): StoryboardSpec {
  return {
    title: draft.title.trim(),
    ...(draft.style?.trim() ? { style: draft.style.trim() } : {}),
    ...(draft.lengthSeconds != null ? { lengthSeconds: draft.lengthSeconds } : {}),
    scenes: draft.scenes.map((scene) => ({ title: scene.title.trim(), snapshots: scene.snapshots.map(toSnapshot) })),
  };
}

function toSnapshot(draft: DraftSnapshot): SpecKeySnapshot {
  const columns = draft.columns?.filter((column) => column.length > 0).map((column) => column.map(toItem));
  const look = SPEC_LOOKS.find((item) => item === draft.look);
  const size = SPEC_SIZES.find((item) => item === draft.size);
  const arrange = SPEC_ARRANGES.find((item) => item === draft.arrange);
  return {
    name: draft.name.trim(),
    pattern: draft.pattern,
    ...(draft.main ? { main: toItem(draft.main) } : {}),
    items: columns && columns.length > 0 ? [] : draft.items.map(toItem),
    ...(columns && columns.length > 0 ? { columns } : {}),
    ...(look ? { look } : {}),
    ...(size ? { size } : {}),
    ...(draft.reveal ? { reveal: draft.reveal } : {}),
    ...(draft.lines != null ? { lines: draft.lines } : {}),
    ...(arrange ? { arrange } : {}),
    say: draft.say.map((line) => line.trim()).filter((line) => line !== ''),
  };
}

function toItem(item: DraftItem): SpecItem {
  const icon = item.icon?.trim().toLowerCase();
  const tone = TONE_ROLES.find((role) => role === item.tone);
  return { label: item.label.trim(), ...(icon ? { icon: icon.includes(':') ? icon : `lucide:${icon}` } : {}), ...(tone ? { tone } : {}) };
}

function syntaxIssues(spec: StoryboardSpec): string[] {
  const issues: string[] = [];
  const check = (path: string, value: string) => {
    if (/[\r\n]/.test(value)) issues.push(`${path}: "${value.replace(/\s+/g, ' ')}" has a line break; it must be one line (the spec has no second line of text)`);
    else if (SYNTAX_CHARS.test(value)) issues.push(`${path}: "${value}" may not contain ( ) , | · or #; reword it`);
  };
  check('title', spec.title);
  spec.scenes.forEach((scene, sceneIndex) => {
    check(`scenes.${sceneIndex}.title`, scene.title);
    scene.snapshots.forEach((snapshot, index) => {
      const at = `scenes.${sceneIndex}.snapshots.${index}`;
      check(`${at}.name`, snapshot.name ?? '');
      if (snapshot.main) check(`${at}.main.label`, snapshot.main.label);
      [...snapshot.items, ...(snapshot.columns ?? []).flat()].forEach((item) => check(`${at} item`, item.label));
      snapshot.say.forEach((line, lineIndex) => {
        if (/[\r\n]/.test(line)) issues.push(`${at}.say.${lineIndex}: a say line must be one line, with no line break`);
      });
    });
  });
  return issues;
}
