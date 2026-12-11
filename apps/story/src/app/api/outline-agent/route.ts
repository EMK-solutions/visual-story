import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { generateOutline, outlineDraftJsonSchema } from '@visual-flow/story-core';
import { devOnly } from '@/lib/server/dev-only';
import { guideVersion, loadOutlineGuide } from '@/lib/server/guide';
import { isKnownIcon } from '@/lib/server/icons';
import { modelConfig, ollamaChat } from '@/lib/server/ollama';

const body = z.object({ brief: z.string().trim().min(10).max(6000) });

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
  const config = modelConfig();
  const started = Date.now();
  const guide = await loadOutlineGuide();
  try {
    const result = await generateOutline({
      brief: parsed.data.brief,
      guide,
      chat: ollamaChat(config, outlineDraftJsonSchema()),
      isKnownIcon,
    });
    return NextResponse.json({
      ok: result.ok,
      attempts: result.attempts,
      issues: result.issues,
      outline: result.text,
      model: config.model,
      guideVersion: guideVersion(guide),
      seconds: Math.round((Date.now() - started) / 100) / 10,
    });
  } catch {
    return NextResponse.json(
      { error: `Could not reach the model "${config.model}". Is Ollama running at ${config.baseUrl}?` },
      { status: 502 },
    );
  }
}
