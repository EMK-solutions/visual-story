import { icons } from 'lucide-react';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { agentScriptJsonSchema, generateScript } from '@visual-flow/story-core';
import { devOnly } from '@/lib/server/dev-only';
import { loadGuide } from '@/lib/server/guide';
import { modelConfig, ollamaChat } from '@/lib/server/ollama';

const body = z.object({ intent: z.string().trim().min(3).max(1000) });

function isKnownIcon(icon: string): boolean {
  if (!icon.startsWith('lucide:')) return false;
  const pascal = icon.slice('lucide:'.length).replace(/(^|-)([a-z0-9])/g, (_m, _d: string, char: string) => char.toUpperCase());
  return pascal in icons;
}

/** POST `{ intent }`: ask the configured model for a story script, retrying on engine issues. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Intent must be 3 to 1000 characters' }, { status: 400 });
  const config = modelConfig();
  const started = Date.now();
  try {
    const result = await generateScript({
      intent: parsed.data.intent,
      guide: await loadGuide(),
      chat: ollamaChat(config, agentScriptJsonSchema()),
      isKnownIcon,
    });
    return NextResponse.json({
      ok: result.ok,
      attempts: result.attempts,
      issues: result.issues,
      script: result.script,
      model: config.model,
      seconds: Math.round((Date.now() - started) / 100) / 10,
    });
  } catch {
    return NextResponse.json(
      { error: `Could not reach the model "${config.model}". Is Ollama running at ${config.baseUrl}?` },
      { status: 502 },
    );
  }
}
