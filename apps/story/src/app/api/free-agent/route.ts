import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import type { ChatMessage, Project } from '@visual-flow/story-core';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { devOnly } from '@/lib/server/dev-only';
import { assembleFreeProject, freeFaults, freeNote, freePrompt, freeSegments, parseAnswer, type FreeAttemptReport, type FreeSegment } from '@/lib/server/free-story';
import { createChat } from '@/lib/server/models';

const MAX_ATTEMPTS = 3;
const GUIDE_PATH = path.resolve(process.cwd(), 'gallery/free-scene-guide.md');

const body = z.object({ words: z.string().trim().min(10).max(6000), model: modelField }).strict();

/** A loose schema: a free project is too varied for a strict one. Open, so providers fall back to JSON mode. */
const FREE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    elements: { type: 'array' },
    snapshots: { type: 'array' },
    scenes: { type: 'array' },
    transitions: { type: 'array' },
    palette: { type: 'object' },
    icons: { type: 'object' },
  },
  required: ['elements', 'snapshots', 'scenes', 'transitions'],
  additionalProperties: true,
};

interface Attempt {
  report: FreeAttemptReport;
  project: Project | null;
}

/** Reads one reply: its faults, and the project when it assembled. */
function judge(reply: string, segments: FreeSegment[], seconds: number): Attempt {
  const parsed = parseAnswer(reply);
  const assembled = parsed === null ? null : assembleFreeProject(parsed, segments, 'free-story');
  const project = assembled?.ok ? assembled.project : null;
  const faults = assembled === null ? ['The answer is not valid JSON.'] : assembled.ok ? freeFaults(assembled.project, segments) : assembled.faults;
  return { report: { seconds, answerChars: reply.length, faults }, project };
}

/** GET: no model call; says only that the route is there. */
export async function GET() {
  const blocked = devOnly();
  return blocked ?? NextResponse.json({ ok: true });
}

/**
 * POST `{ words }`: ask the model to write a whole story project for the words (the free level),
 * up to three times, each retry in the same chat with the faults of the last answer.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send the words as 10 to 6000 characters' }, { status: 400 });
  const choice = chooseModel(parsed.data.model);
  if (choice instanceof NextResponse) return choice;
  const started = Date.now();
  const segments = freeSegments(parsed.data.words);
  try {
    const guide = await readFile(GUIDE_PATH, 'utf8');
    const { chat, usage } = createChat(choice, FREE_SCHEMA);
    const messages: ChatMessage[] = [{ role: 'user', content: freePrompt(guide, segments) }];
    const attempts: FreeAttemptReport[] = [];
    let project: Project | null = null;
    let answer = '';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const attemptStarted = Date.now();
      answer = await chat(messages);
      const seconds = Math.round((Date.now() - attemptStarted) / 100) / 10;
      const judged = judge(answer, segments, seconds);
      attempts.push(judged.report);
      project = judged.project ?? project;
      if (judged.report.faults.length === 0) break;
      messages.push({ role: 'assistant', content: answer }, { role: 'user', content: freeNote(judged.report.faults.join('\n')) });
    }
    const last = attempts[attempts.length - 1];
    return NextResponse.json({ ok: last?.faults.length === 0, attempts, project, answer, ...modelReport(choice, usage, started) });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
