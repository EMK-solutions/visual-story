import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { judgeRequestSchema, type JudgeResponse } from '@/lib/judge-types';
import { judgeStills } from '@/lib/judge-stills';
import { chooseModel, modelErrorResponse, modelReport } from '@/lib/server/agent-model';
import { devOnly } from '@/lib/server/dev-only';
import { compileVersion, findVersion } from '@/lib/server/gallery';
import { askJudge, judgePrompt, visionFor } from '@/lib/server/judge';
import { emptyUsage } from '@/lib/server/models/types';

const RUBRIC_PATH = path.resolve(process.cwd(), 'gallery/judge-rubric.md');

/** GET: no model call; says only that the route is there. */
export async function GET() {
  return devOnly() ?? NextResponse.json({ ok: true });
}

/**
 * POST `{ patternId, versionId, provider, model?, images: [{ label, pngBase64 }] }`: a vision model judges the
 * stills of one gallery version along `gallery/judge-rubric.md`. The keys stay on the server.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = judgeRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send patternId, versionId, provider, model and the images' }, { status: 400 });
  const { patternId, versionId, provider, model, images } = parsed.data;
  const choice = chooseModel({ provider, ...(model ? { model } : {}) });
  if (choice instanceof NextResponse) return choice;
  const found = await findVersion(patternId, versionId);
  if (!found) return NextResponse.json({ error: 'No such pattern or version' }, { status: 404 });
  const compiled = await compileVersion(found.entry, found.version);
  if (!compiled.ok) return NextResponse.json({ error: 'This version does not compile', issues: compiled.issues }, { status: 422 });
  const stills = judgeStills(compiled.project);
  const known = new Set(stills.map((still) => still.label));
  const unknown = images.find((image) => !known.has(image.label));
  if (unknown) return NextResponse.json({ error: `The story has no still "${unknown.label}"` }, { status: 400 });
  const started = Date.now();
  try {
    const rubric = await readFile(RUBRIC_PATH, 'utf8');
    const sent = new Set(images.map((image) => image.label));
    const prompt = judgePrompt(rubric, compiled.project, stills.filter((still) => sent.has(still.label)), found.entry.pattern?.style);
    const usage = emptyUsage();
    const answer = await askJudge(visionFor(choice, usage), prompt, images);
    const report = modelReport(choice, usage, started);
    const body: JudgeResponse = { answer, provider: report.provider, model: report.model, costUsd: report.costUsd, seconds: report.seconds, calls: usage.calls };
    return NextResponse.json(body);
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
