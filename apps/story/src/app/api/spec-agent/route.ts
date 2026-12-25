import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { generateSpecFromNarration, generateStoryboardSpec, narrationDraftJsonSchema, specDraftJsonSchema, splitSegments, type ChatFn, type GenerateSpecResult } from '@visual-flow/story-core';
import { scriptProblem } from '@/lib/narration';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion, loadScriptSpecGuide, loadSpecGuide } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { createChat } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';
import { specFingerprint } from '@/lib/server/spec-fingerprint';

/** The longest text that is read at all; `scriptProblem` says what a script may have. */
const MAX_TEXT_CHARS = 20_000;
const MAX_SEGMENTS = 400;
const MAX_SEGMENT_SECONDS = 600;

const briefBody = z.object({ brief: z.string().trim().min(10).max(6000), model: modelField }).strict();
const narrationBody = z
  .object({
    narration: z.object({ text: z.string().max(MAX_TEXT_CHARS), seconds: z.array(z.number().min(0).max(MAX_SEGMENT_SECONDS)).max(MAX_SEGMENTS).nullable() }).strict(),
    model: modelField,
  })
  .strict();
const body = z.union([briefBody, narrationBody]);

/** What the model is asked with: its guide, the shape of its answer, and the loop that checks it. */
interface DraftJob {
  guide: string;
  schema: Record<string, unknown>;
  run: (chat: ChatFn) => Promise<GenerateSpecResult>;
}

async function draftJob(request: z.infer<typeof body>): Promise<DraftJob> {
  if ('narration' in request) {
    const guide = await loadScriptSpecGuide();
    return { guide, schema: narrationDraftJsonSchema(), run: (chat) => generateSpecFromNarration({ ...request.narration, guide, chat, isKnownIcon }) };
  }
  const guide = await loadSpecGuide();
  return { guide, schema: specDraftJsonSchema(), run: (chat) => generateStoryboardSpec({ brief: request.brief, guide, chat, isKnownIcon }) };
}

/** Why a script can't be drafted from, or null. The text is cut here, so the times must be those of its segments. */
function narrationProblem({ text, seconds }: z.infer<typeof narrationBody>['narration']): string | null {
  const problem = scriptProblem(text);
  if (problem !== null) return problem;
  return seconds !== null && seconds.length !== splitSegments(text).length ? 'The times do not fit the script. Draft again.' : null;
}

/** GET: the fingerprint of the guide, schema and engine this server runs. No model call. */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  return NextResponse.json({ fingerprint: await specFingerprint() });
}

/**
 * POST `{ brief }` or `{ narration: { text, seconds } }`: ask the configured model to draft a
 * storyboard spec from the person's own description, or from a script that is spoken as it is
 * (`seconds` per segment; null: estimated), retrying until the spec compiles. Answers with the
 * spec as text, ready for the lab's spec editor.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Describe the story in 10 to 6000 characters' }, { status: 400 });
  }
  const problem = 'narration' in parsed.data ? narrationProblem(parsed.data.narration) : null;
  if (problem !== null) return NextResponse.json({ error: problem }, { status: 400 });
  const choice = chooseModel(parsed.data.model);
  if (choice instanceof NextResponse) return choice;
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  const { guide, schema, run } = await draftJob(parsed.data);
  try {
    const { chat, usage } = createChat(choice, schema, meter);
    const result = await run(chat);
    return NextResponse.json({
      ok: result.ok,
      attempts: result.attempts,
      issues: result.issues,
      attemptIssues: result.attemptIssues,
      spec: result.text,
      guideVersion: guideVersion(guide),
      ...modelReport(choice, usage, started),
    });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
