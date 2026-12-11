import { outlineBeatCounts, outlineToPrompt, type AuthoringOutline } from '../authoring-outline';
import type { Project } from '../types';
import { outlineToScript } from './from-outline';
import { ScriptError, agentScriptSchema, compileScript, type StoryScript } from './script';

/**
 * The authoring loop, independent of any model API: ask for a script, compile it,
 * and send the engine's issues back until it plays or the attempts run out.
 * The caller supplies `chat`, so the same loop serves a local model, a cloud
 * model, or a test double.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** One model turn: the conversation so far in, the reply text out. */
export type ChatFn = (messages: ChatMessage[]) => Promise<string>;

/** What to write about: a one-line intent, or a parsed outline whose shape the script must keep. */
export type GenerateInput = { intent: string; outline?: undefined } | { outline: AuthoringOutline; intent?: string };

export type GenerateOptions = GenerateInput & GenerateSettings;

export interface GenerateSettings {
  /** The authoring guide, sent as the system prompt. */
  guide: string;
  chat: ChatFn;
  /** First try plus retries. Omitted means 3. */
  maxAttempts?: number;
  /** Rejects an icon reference the renderer cannot draw, so the model picks another. */
  isKnownIcon?: (icon: string) => boolean;
}

export interface GenerateResult {
  ok: boolean;
  attempts: number;
  /** The last reply, parsed when it was JSON. */
  script: unknown;
  /** Present when `ok`. */
  project?: Project;
  /** The last attempt's issues. Empty when `ok`. */
  issues: string[];
  /**
   * Set when the model's scripts did not play and the outline's baseline script
   * (`outlineToScript`) was returned instead: the issues of the model's last try.
   */
  fallback?: { issues: string[] };
}

const DEFAULT_ATTEMPTS = 3;

export async function generateScript(options: GenerateOptions): Promise<GenerateResult> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const baseline = options.outline ? outlineToScript(options.outline, slugOf(options.outline.title)) : null;
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: requestMessage(options, baseline) },
  ];
  let last: GenerateResult = { ok: false, attempts: 0, script: null, issues: ['The model was not called'] };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    const checked = check(reply, options.isKnownIcon);
    const shapeIssues = options.outline && checked.project ? outlineShapeIssues(options.outline, checked.project) : [];
    last =
      shapeIssues.length > 0
        ? { ok: false, script: checked.script, issues: shapeIssues, attempts: attempt }
        : { ...checked, attempts: attempt };
    if (last.ok) return last;
    messages.push(
      { role: 'assistant', content: reply },
      {
        role: 'user',
        content: `The engine could not play that script:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\nFix only what these messages name, and return the whole corrected script as JSON.`,
      },
    );
  }
  return baseline ? fallbackTo(baseline, last) : last;
}

/** The baseline always keeps the outline's shape; it replaces a model script that does not play. */
function fallbackTo(baseline: StoryScript, last: GenerateResult): GenerateResult {
  const checked = check(JSON.stringify(baseline));
  return checked.ok ? { ...checked, attempts: last.attempts, fallback: { issues: last.issues } } : last;
}

function slugOf(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'from-outline';
}

export const OUTLINE_INSTRUCTIONS = [
  'Write the script for this outline. Keep its shape exactly:',
  '- one scene per section, in order, with the section title as the scene title;',
  "- one beat per numbered say line, with that sentence as the beat's line (the first line of section 1 is start's line);",
  '- every item becomes an element with its icon and tone; main + items → explain; focus → focus on that element, then explain its items; items with no main → grow; hint zoom → zoom with reveal and return; hint travel → travel.',
].join('\n');

export const BASELINE_INSTRUCTIONS = [
  'A starting script for this outline follows. It already plays and has the right beats: the first line of section 1 is on start, and every other line is on the step that shows it.',
  'Improve it: pick layouts, sides, arrangements and tones that fit the meaning, and better `why`s. You may swap a verb for one that suits the section better.',
  'Keep every line on a beat of the same scene, in the same order. Count the beats of each verb before you change it.',
].join('\n');

function requestMessage(input: GenerateInput, baseline: StoryScript | null): string {
  if (!input.outline) return `Request: ${input.intent.trim()}`;
  const intent = input.intent?.trim() ? `Request: ${input.intent.trim()}\n\n` : '';
  const start = baseline ? `\n\n${BASELINE_INSTRUCTIONS}\n\nStarting script:\n${JSON.stringify(baseline)}` : '';
  return `${intent}${OUTLINE_INSTRUCTIONS}\n\nOutline:\n${outlineToPrompt(input.outline)}${start}`;
}

/** A script made from an outline must keep its sections and beats. */
export function outlineShapeIssues(outline: AuthoringOutline, project: Project): string[] {
  const expected = outlineBeatCounts(outline);
  const { sceneIds, scenes } = project.story;
  if (sceneIds.length !== expected.length) {
    return [`The outline has ${expected.length} sections but the script has ${sceneIds.length} scenes; write one scene per section`];
  }
  return sceneIds.flatMap((sceneId, index) => {
    const beats = scenes[sceneId]?.beats.length ?? 0;
    const want = expected[index] ?? 0;
    return beats === want
      ? []
      : [`scenes.${index} ("${outline.sections[index]?.title ?? ''}"): ${beats} beats, but the section has ${want} say lines; make one beat per line`];
  });
}

/** Parse, check the agent form and the icons, then compile. */
export function check(reply: string, isKnownIcon?: (icon: string) => boolean): Omit<GenerateResult, 'attempts'> {
  let script: unknown;
  try {
    script = JSON.parse(stripFence(reply));
  } catch {
    return { ok: false, script: null, issues: ['The reply is not valid JSON. Return one JSON object and nothing else.'] };
  }
  const shape = agentScriptSchema.safeParse(script);
  if (!shape.success) {
    return {
      ok: false,
      script,
      issues: shape.error.issues.map((issue) => `${issue.path.join('.') || 'script'}: ${issue.message}`),
    };
  }
  const iconIssues = isKnownIcon
    ? shape.data.elements.flatMap((element) =>
        'icon' in element.content && element.content.icon != null && !isKnownIcon(element.content.icon)
          ? [`elements "${element.id}": icon "${element.content.icon}" does not exist; pick one from the list in the guide`]
          : [],
      )
    : [];
  if (iconIssues.length > 0) return { ok: false, script, issues: iconIssues };
  try {
    return { ok: true, script, project: compileScript(script), issues: [] };
  } catch (error) {
    return {
      ok: false,
      script,
      issues: error instanceof ScriptError ? error.issues : [error instanceof Error ? error.message : String(error)],
    };
  }
}

/** Models sometimes wrap JSON in a Markdown fence despite being told not to. */
export function stripFence(reply: string): string {
  const trimmed = reply.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  return fenced?.[1] ?? trimmed;
}
