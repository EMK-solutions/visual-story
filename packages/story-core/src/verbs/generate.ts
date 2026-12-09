import type { Project } from '../types';
import { ScriptError, agentScriptSchema, compileScript } from './script';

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

export interface GenerateOptions {
  intent: string;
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
}

const DEFAULT_ATTEMPTS = 3;

export async function generateScript(options: GenerateOptions): Promise<GenerateResult> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: `Request: ${options.intent.trim()}` },
  ];
  let last: GenerateResult = { ok: false, attempts: 0, script: null, issues: ['The model was not called'] };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    last = { ...check(reply, options.isKnownIcon), attempts: attempt };
    if (last.ok) return last;
    messages.push(
      { role: 'assistant', content: reply },
      {
        role: 'user',
        content: `The engine could not play that script:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\nFix only what these messages name, and return the whole corrected script as JSON.`,
      },
    );
  }
  return last;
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
function stripFence(reply: string): string {
  const trimmed = reply.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  return fenced?.[1] ?? trimmed;
}
