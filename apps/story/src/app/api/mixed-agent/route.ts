import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { parseAnswer, type ChatMessage, type FreeSegment, type Project } from '@visual-flow/story-core';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { devOnly } from '@/lib/server/dev-only';
import { isKnownIcon } from '@/lib/server/icons';
import { guideVersion } from '@/lib/server/guide';
import { guideSettingsField, retryNote, scenesField, scenesInOrder } from '@/lib/server/agent-fields';
import { DEFAULT_GUIDE_SETTINGS, loadMixedGuide, MIXED_VARIANTS, scriptRequest } from '@/lib/server/mixed-guide';
import { assembleMixedProject, type MixedMode } from '@/lib/server/mixed-story';
import { costOf, createChat, type ModelChoice } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';
import type { UsageMeter } from '@/lib/server/usage/usage-meter';

const MAX_ATTEMPTS = 3;
const MAX_SEGMENTS = 80;

const body = z
  .object({
    /** The script's segments, in order; their words are spoken as they are. */
    segments: z.array(z.string().trim().min(1).max(600)).min(1).max(MAX_SEGMENTS),
    variant: z.enum(MIXED_VARIANTS).default('open'),
    model: modelField,
    /** The author's expected style, in a few words. */
    style: z.string().trim().min(1).max(400).optional(),
    /** Parts of the `l0` guide chosen for this run; omitted ones are the defaults. */
    guide: guideSettingsField,
    /** The author's scenes: what each should show, and the segments it speaks (1-based). */
    scenes: scenesField,
    /** Notes on an earlier answer: the model revises that answer. */
    revise: z.object({ answer: z.string().min(2).max(400000), notes: z.string().trim().min(1).max(12000) }).strict().optional(),
    /**
     * A question about the answer, asked in the same chat after the last attempt (a test of the guide:
     * why did you not use this helper?). With `previous`, no story is written: the question is about that earlier answer.
     */
    ask: z.object({ question: z.string().trim().min(1).max(4000), previous: z.string().min(2).max(400000).optional() }).strict().optional(),
  })
  .strict();

/** Loose: a mixed answer is too varied for a strict schema. Open, so providers fall back to JSON mode. */
const MIXED_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: { title: { type: 'string' }, palette: { type: 'object' }, icons: { type: 'object' }, scenes: { type: 'array' } },
  required: ['scenes'],
  additionalProperties: true,
};

interface AttemptReport {
  seconds: number;
  answerChars: number;
  modes: MixedMode[];
  faults: string[];
}

/** The reply to a question about an answer: words, not a story. */
const ASK_SCHEMA: Record<string, unknown> = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'], additionalProperties: false };

/** Asks the question after the answer, in the same chat; the reply and what it cost. */
async function askAbout(choice: ModelChoice, meter: UsageMeter, messages: ChatMessage[], answer: string, question: string): Promise<{ question: string; reply: string; costUsd: number | null }> {
  const { chat, usage } = createChat(choice, ASK_SCHEMA, meter);
  const raw = await chat([...messages, { role: 'assistant', content: answer }, { role: 'user', content: `${question}\n\nAnswer as JSON: { "answer": "<your answer>" }.` }]);
  const value = parseAnswer(raw);
  const reply = value !== null && typeof value === 'object' && 'answer' in value && typeof value.answer === 'string' ? value.answer : raw;
  return { question, reply, costUsd: costOf(choice, usage) };
}

const reviseNote = (notes: string): string =>
  `## A designer looked at the pictures of your story\n\n${notes.trim()}\n\nRevise the story so that every note is fixed, keeping what works. You may change the way of any scene. Answer with the whole corrected JSON object, nothing else.`;

/** GET: no model call; says only that the route is there. */
export async function GET() {
  const blocked = devOnly();
  return blocked ?? NextResponse.json({ ok: true, variants: MIXED_VARIANTS });
}

/**
 * POST `{ segments, variant }`: ask the model to write a mixed story, scene by scene in layouts or
 * free mode, up to three times, each retry in the same chat with the faults of the last answer.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send 1 to 80 segments of words' }, { status: 400 });
  const choice = chooseModel(parsed.data.model);
  if (choice instanceof NextResponse) return choice;
  const started = Date.now();
  const segments: FreeSegment[] = parsed.data.segments.map((text, index) => ({ id: `s${index + 1}`, text }));
  const scenes = parsed.data.scenes ?? [];
  if (!scenesInOrder(scenes, segments.length)) {
    return NextResponse.json({ error: 'The scenes must take the segments in order, from the first to the last.' }, { status: 400 });
  }
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  try {
    const guide = await loadMixedGuide(parsed.data.variant, { ...DEFAULT_GUIDE_SETTINGS, ...parsed.data.guide });
    const { chat, usage } = createChat(choice, MIXED_SCHEMA, meter);
    const messages: ChatMessage[] = [
      { role: 'system', content: guide },
      { role: 'user', content: scriptRequest(parsed.data.segments, parsed.data.style, scenes) },
    ];
    const { revise, ask } = parsed.data;
    if (ask?.previous) return NextResponse.json({ ok: true, asked: await askAbout(choice, meter, messages, ask.previous, ask.question) });
    if (revise) messages.push({ role: 'assistant', content: revise.answer }, { role: 'user', content: reviseNote(revise.notes) });
    const attempts: AttemptReport[] = [];
    let project: Project | null = null;
    let answer = '';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const attemptStarted = Date.now();
      answer = await chat(messages);
      const value = parseAnswer(answer);
      const assembled = value === null ? null : assembleMixedProject(value, segments, 'mixed-story', { isKnownIcon, scenes });
      const faults = assembled === null ? ['The answer is not valid JSON.'] : assembled.faults;
      attempts.push({ seconds: Math.round((Date.now() - attemptStarted) / 100) / 10, answerChars: answer.length, modes: assembled?.parts.map((part) => part.mode) ?? [], faults });
      project = assembled?.project ?? project;
      if (faults.length === 0) break;
      messages.push({ role: 'assistant', content: answer }, { role: 'user', content: retryNote(faults) });
    }
    const last = attempts[attempts.length - 1];
    // A last answer with faults is already in the chat, with the note on them: ask about it as the model left it.
    const history = last && last.faults.length > 0 ? messages.slice(0, -2) : messages;
    const asked = ask ? await askAbout(choice, meter, history, answer, ask.question) : undefined;
    return NextResponse.json({ ok: last?.faults.length === 0, variant: parsed.data.variant, guideVersion: guideVersion(guide), attempts, project, answer, ...modelReport(choice, usage, started), ...(asked ? { asked } : {}) });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
