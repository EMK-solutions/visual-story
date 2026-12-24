import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { generateOutline, outlineDraftJsonSchema } from '@visual-flow/story-core';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion, loadOutlineGuide } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { createChat } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';

const body = z.object({ brief: z.string().trim().min(10).max(6000), model: modelField });

/**
 * POST `{ brief }`: ask the configured model to draft an outline from the
 * person's own description, retrying on outline issues. Answers with the
 * outline as text, ready for the lab's outline editor.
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
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  const guide = await loadOutlineGuide();
  try {
    const { chat, usage } = createChat(choice, outlineDraftJsonSchema(), meter);
    const result = await generateOutline({
      brief: parsed.data.brief,
      guide,
      chat,
      isKnownIcon,
    });
    return NextResponse.json({
      ok: result.ok,
      attempts: result.attempts,
      issues: result.issues,
      outline: result.text,
      guideVersion: guideVersion(guide),
      ...modelReport(choice, usage, started),
    });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
