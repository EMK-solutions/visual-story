import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { narrationRevisionJsonSchema, parseStoryboardSpec, reviseStoryboardSpec, revisionDraftJsonSchema } from '@visual-flow/story-core';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion, loadScriptSpecGuide, loadSpecGuide } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { createChat } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';

const place = { scene: z.number().int().min(1).max(20), snapshot: z.number().int().min(1).max(50) };
/** A note quotes what is spoken there, and one picture may have several segments of a script. */
const MAX_LINE_CHARS = 4000;
const body = z.object({
  spec: z.string().trim().min(10).max(20000),
  notes: z
    .array(z.object({ ...place, step: z.number().int().min(1).max(50).optional(), line: z.string().max(MAX_LINE_CHARS).optional(), note: z.string().trim().min(1).max(1000) }))
    .min(1)
    .max(60),
  approved: z.array(z.object(place)).max(200).default([]),
  feedback: z.string().max(4000).optional(),
  keepWords: z.boolean().default(false),
  model: modelField,
});

/**
 * POST `{ spec, notes, approved, feedback?, keepWords? }`: ask the configured model to revise
 * a storyboard spec from the review notes, retrying until the revision compiles
 * and keeps the approved key snapshots and the scenes without notes. Answers with
 * the revised spec as text, and the notes the model could not carry out (with why). With `keepWords` the words are the author's: the model sees and answers segment
 * numbers, so it can't change one.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Send the spec, at least one note, and the approved key snapshots' }, { status: 400 });
  }
  const spec = parseStoryboardSpec(parsed.data.spec);
  if (!spec.ok) return NextResponse.json({ error: 'The spec has issues; fix them before revising' }, { status: 400 });
  const choice = chooseModel(parsed.data.model);
  if (choice instanceof NextResponse) return choice;
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  const { keepWords } = parsed.data;
  const guide = await (keepWords ? loadScriptSpecGuide() : loadSpecGuide());
  try {
    const { chat, usage } = createChat(choice, keepWords ? narrationRevisionJsonSchema() : revisionDraftJsonSchema(), meter);
    const result = await reviseStoryboardSpec({
      spec: spec.spec,
      notes: parsed.data.notes,
      approved: parsed.data.approved,
      ...(parsed.data.feedback?.trim() ? { feedback: parsed.data.feedback } : {}),
      keepWords,
      guide,
      chat,
      isKnownIcon,
    });
    return NextResponse.json({
      ok: result.ok,
      attempts: result.attempts,
      issues: result.issues,
      attemptIssues: result.attemptIssues,
      spec: result.text,
      notApplied: result.notApplied,
      removed: result.removed,
      moved: result.moved,
      unchanged: result.unchanged,
      guideVersion: guideVersion(guide),
      ...modelReport(choice, usage, started),
    });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
