import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { generateStoryboardSpec, specDraftJsonSchema } from '@visual-flow/story-core';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion, loadSpecGuide } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { createChat } from '@/lib/server/models';
import { specFingerprint } from '@/lib/server/spec-fingerprint';

const body = z.object({ brief: z.string().trim().min(10).max(6000), model: modelField });

/** GET: the fingerprint of the guide, schema and engine this server runs. No model call. */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  return NextResponse.json({ fingerprint: await specFingerprint() });
}

/**
 * POST `{ brief }`: ask the configured model to draft a storyboard spec from the
 * person's own description, retrying until the spec compiles. Answers with the
 * spec as text, ready for the lab's spec editor.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Describe the story in 10 to 6000 characters' }, { status: 400 });
  }
  const choice = chooseModel(parsed.data.model);
  if (choice instanceof NextResponse) return choice;
  const started = Date.now();
  const guide = await loadSpecGuide();
  try {
    const { chat, usage } = createChat(choice, specDraftJsonSchema());
    const result = await generateStoryboardSpec({
      brief: parsed.data.brief,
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
      guideVersion: guideVersion(guide),
      ...modelReport(choice, usage, started),
    });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
