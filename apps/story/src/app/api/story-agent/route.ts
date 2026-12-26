import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { agentScriptJsonSchema, generateScript, parseOutline, type GenerateInput } from '@visual-flow/story-core';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion, loadGuide } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { chooseModel, modelErrorResponse, modelField, modelReport } from '@/lib/server/agent-model';
import { createChat } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';

const body = z.union([
  z.object({ outline: z.string().trim().min(10).max(20_000), intent: z.string().trim().max(1000).optional(), model: modelField }),
  z.object({ intent: z.string().trim().min(3).max(1000), model: modelField }),
]);

type Body = z.infer<typeof body>;

/** The generate input, or the outline's parse issues. */
function toInput(data: Body): GenerateInput | { issues: string[] } {
  if (!('outline' in data)) return { intent: data.intent };
  const parsed = parseOutline(data.outline, { isKnownIcon });
  if (!parsed.ok) return { issues: parsed.issues };
  return data.intent ? { outline: parsed.outline, intent: data.intent } : { outline: parsed.outline };
}

/**
 * POST `{ intent }` or `{ outline }`: ask the configured model for a story
 * script, retrying on engine issues. An outline's sections and beats must be kept.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Send an intent of 3 to 1000 characters, or an outline' }, { status: 400 });
  }
  const input = toInput(parsed.data);
  if ('issues' in input) return NextResponse.json({ error: 'The outline has issues', issues: input.issues }, { status: 400 });
  const choice = chooseModel(parsed.data.model);
  if (choice instanceof NextResponse) return choice;
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  const guide = await loadGuide();
  try {
    const { chat, usage } = createChat(choice, agentScriptJsonSchema(), meter);
    const result = await generateScript({
      ...input,
      guide,
      chat,
      isKnownIcon,
    });
    return NextResponse.json({
      ok: result.ok,
      attempts: result.attempts,
      issues: result.issues,
      script: result.script,
      fallback: result.fallback ?? null,
      guideVersion: guideVersion(guide),
      ...modelReport(choice, usage, started),
    });
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
