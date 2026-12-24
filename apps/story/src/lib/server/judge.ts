import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import type { Project } from '@visual-flow/story-core';
import { judgeAnswerSchema, MAX_ISSUES, type JudgeAnswer } from '@/lib/judge-types';
import type { JudgeStill } from '@/lib/judge-stills';
import { anthropicError } from './models/anthropic';
import { openAiError } from './models/openai';
import { meteredCall } from './models/metered-call';
import { mostVisionMicrosOf } from './models/model-cost';
import { addUsage, ModelError, type ModelChoice, type ModelUsage } from './models/types';
import type { UsageMeter } from './usage/usage-meter';

const MAX_TOKENS = 8_000;
const PNG = 'image/png';

export interface JudgeImage {
  label: string;
  pngBase64: string;
}

/** One vision call: the text, then the images in order. Returns the model's text. */
export type VisionFn = (prompt: string, images: readonly JudgeImage[]) => Promise<string>;

/** `1. Words of the first segment`: the segments of the story, numbered in order. */
export function numberedSegments(project: Project): { numberOf: Map<string, number>; text: string } {
  const numberOf = new Map(project.speech.segments.map((segment, index) => [segment.id, index + 1] as const));
  const text = project.speech.segments.map((segment, index) => `${index + 1}. ${segment.text}`).join('\n');
  return { numberOf, text };
}

/** The whole text prompt: the rubric, the words, the expected style if there is one, and the list of stills that follow as images. */
export function judgePrompt(rubric: string, project: Project, stills: readonly JudgeStill[], style?: string): string {
  const { numberOf, text } = numberedSegments(project);
  const list = stills
    .map((still) => {
      const number = still.segmentId === undefined ? undefined : numberOf.get(still.segmentId);
      return still.kind === 'key' ? `- ${still.label} (key): shown while segment ${number ?? '?'} is spoken` : `- ${still.label} (interim): passed on the way, no segment of its own`;
    })
    .join('\n');
  const expected = style ? `\n\n## Expected style\n\n${style}` : '';
  return `${rubric.trim()}\n\n## The spoken words, in numbered segments\n\n${text}${expected}\n\n## The stills, in order\n\nThe images follow in this order, each after a line with its label.\n\n${list}\n\nAnswer with the JSON object only.`;
}

/** The first JSON object in a reply, also when the model wrapped it in a code fence or prose. */
function jsonOf(reply: string): unknown {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(reply.slice(start, end + 1));
  } catch {
    return null;
  }
}

export type ParsedAnswer = { ok: true; answer: JudgeAnswer } | { ok: false; problem: string };

/** The answer as the rubric defines it, or what is wrong with the reply. At most 12 issues. */
export function parseJudgeAnswer(reply: string): ParsedAnswer {
  const json = jsonOf(reply);
  if (json === null) return { ok: false, problem: 'The reply is not a JSON object.' };
  const parsed = judgeAnswerSchema.safeParse(json);
  if (parsed.success) return { ok: true, answer: parsed.data };
  const tooMany = Array.isArray((json as { issues?: unknown }).issues) && (json as { issues: unknown[] }).issues.length > MAX_ISSUES;
  return { ok: false, problem: tooMany ? `Give at most ${MAX_ISSUES} issues.` : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ') };
}

/** Asks once, and once more with the problem named when the answer is invalid. */
export async function askJudge(vision: VisionFn, prompt: string, images: readonly JudgeImage[]): Promise<JudgeAnswer> {
  let note = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const parsed = parseJudgeAnswer(await vision(`${prompt}${note}`, images));
    if (parsed.ok) return parsed.answer;
    note = `\n\nYour last answer was not valid: ${parsed.problem} Answer again with the JSON object only.`;
  }
  throw new ModelError('bad-reply', 'The judge did not answer with the JSON the rubric asks for.');
}

function openAiVision(model: string, usage: ModelUsage): VisionFn {
  const client = new OpenAI();
  return async (prompt, images) => {
    try {
      const content: OpenAI.Responses.ResponseInputContent[] = [{ type: 'input_text', text: prompt }];
      for (const image of images) {
        content.push({ type: 'input_text', text: `Still: ${image.label}` }, { type: 'input_image', image_url: `data:${PNG};base64,${image.pngBase64}`, detail: 'high' });
      }
      const response = await client.responses.create({ model, max_output_tokens: MAX_TOKENS, input: [{ role: 'user', content }] });
      addUsage(usage, {
        inputTokens: response.usage?.input_tokens,
        outputTokens: response.usage?.output_tokens,
        cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? 0,
      });
      if (!response.output_text) throw new ModelError('bad-reply', 'The OpenAI model replied without text.');
      return response.output_text;
    } catch (error) {
      throw openAiError(error);
    }
  };
}

function anthropicVision(model: string, usage: ModelUsage): VisionFn {
  const client = new Anthropic();
  return async (prompt, images) => {
    try {
      const content: Anthropic.ContentBlockParam[] = [{ type: 'text', text: prompt }];
      for (const image of images) {
        content.push({ type: 'text', text: `Still: ${image.label}` }, { type: 'image', source: { type: 'base64', media_type: PNG, data: image.pngBase64 } });
      }
      const response = await client.messages.create({ model, max_tokens: MAX_TOKENS, messages: [{ role: 'user', content }] });
      const cachedInputTokens = response.usage.cache_read_input_tokens ?? 0;
      addUsage(usage, {
        // Anthropic's `input_tokens` leaves out both what it wrote to the cache and what it read from it.
        inputTokens: response.usage.input_tokens + (response.usage.cache_creation_input_tokens ?? 0) + cachedInputTokens,
        outputTokens: response.usage.output_tokens,
        cachedInputTokens,
      });
      if (response.stop_reason === 'refusal') throw new ModelError('refused', 'Claude declined this request.');
      const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
      if (!text) throw new ModelError('bad-reply', 'Claude replied without text.');
      return text;
    } catch (error) {
      throw anthropicError(error);
    }
  };
}

function providerVision(choice: ModelChoice, usage: ModelUsage): VisionFn {
  if (choice.provider === 'openai') return openAiVision(choice.model, usage);
  if (choice.provider === 'anthropic') return anthropicVision(choice.model, usage);
  throw new ModelError('failed', `${choice.provider} cannot judge pictures.`);
}

/** The vision call of a provider that can see. Its calls add their tokens to `usage`, and `meter` counts each answer by itself. */
export function visionFor(choice: ModelChoice, usage: ModelUsage, meter: UsageMeter): VisionFn {
  const ask = providerVision(choice, usage);
  return (prompt, images) => {
    const text = `${prompt}${images.map(({ label }) => label).join()}`;
    return meteredCall(meter, choice, usage, mostVisionMicrosOf(choice, text, images.length, MAX_TOKENS), () => ask(prompt, images));
  };
}
