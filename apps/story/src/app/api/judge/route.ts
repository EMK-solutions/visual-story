import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import type { Project } from '@visual-flow/story-core';
import { judgeRequestSchema, type JudgeRequest, type JudgeResponse } from '@/lib/judge-types';
import { judgeStills } from '@/lib/judge-stills';
import { chooseModel, modelErrorResponse, modelReport } from '@/lib/server/agent-model';
import { devOnly } from '@/lib/server/dev-only';
import { compileVersion, findVersion } from '@/lib/server/gallery';
import { askJudge, judgePrompt, visionFor } from '@/lib/server/judge';
import { readVersion } from '@/lib/server/storyboards';
import { emptyUsage } from '@/lib/server/models/types';
import { usageMeter } from '@/lib/server/usage/request-meter';

const RUBRIC_PATH = path.resolve(process.cwd(), 'gallery/judge-rubric.md');

/** GET: no model call; says only that the route is there. */
export async function GET() {
  return devOnly() ?? NextResponse.json({ ok: true });
}

type Judged = { ok: true; project: Project; style?: string } | { ok: false; response: NextResponse };

/** The gallery version's compiled project and its pattern's style. */
async function galleryProject(patternId: string, versionId: string): Promise<Judged> {
  const found = await findVersion(patternId, versionId);
  if (!found) return { ok: false, response: NextResponse.json({ error: 'No such pattern or version' }, { status: 404 }) };
  const compiled = await compileVersion(found.entry, found.version);
  if (!compiled.ok) return { ok: false, response: NextResponse.json({ error: 'This version does not compile', issues: compiled.issues }, { status: 422 }) };
  const style = found.entry.pattern?.style;
  return { ok: true, project: compiled.project, ...(style ? { style } : {}) };
}

/** The storyboard version's stored project; a storyboard has no expected style. */
async function storyboardProject(storyboardId: string, versionId: string): Promise<Judged> {
  let read: Awaited<ReturnType<typeof readVersion>>;
  try {
    read = await readVersion(storyboardId, versionId);
  } catch {
    return { ok: false, response: NextResponse.json({ error: 'The version could not be read.' }, { status: 500 }) };
  }
  if (!read) return { ok: false, response: NextResponse.json({ error: 'No such storyboard or version.' }, { status: 404 }) };
  if (!read.project) return { ok: false, response: NextResponse.json({ error: 'This version has no project.' }, { status: 422 }) };
  return { ok: true, project: read.project };
}

/** The project to judge and its expected style, from a gallery version or a storyboard version. */
async function judgedProject(data: JudgeRequest): Promise<Judged> {
  return 'patternId' in data ? galleryProject(data.patternId, data.versionId) : storyboardProject(data.storyboardId, data.versionId);
}

/**
 * POST `{ patternId, versionId, provider, model?, images: [{ label, pngBase64 }] }` (a gallery version) or
 * `{ storyboardId, versionId, provider, model?, images }` (a storyboard version of the studio, judged with no
 * expected style): a vision model judges the stills along `gallery/judge-rubric.md`. The keys stay on the server.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = judgeRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send patternId or storyboardId, versionId, provider, model and the images' }, { status: 400 });
  const { provider, model, images } = parsed.data;
  const choice = chooseModel({ provider, ...(model ? { model } : {}) });
  if (choice instanceof NextResponse) return choice;
  const judged = await judgedProject(parsed.data);
  if (!judged.ok) return judged.response;
  const stills = judgeStills(judged.project);
  const known = new Set(stills.map((still) => still.label));
  const unknown = images.find((image) => !known.has(image.label));
  if (unknown) return NextResponse.json({ error: `The story has no still "${unknown.label}"` }, { status: 400 });
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  try {
    const rubric = await readFile(RUBRIC_PATH, 'utf8');
    const sent = new Set(images.map((image) => image.label));
    const prompt = judgePrompt(rubric, judged.project, stills.filter((still) => sent.has(still.label)), judged.style);
    const usage = emptyUsage();
    const answer = await askJudge(visionFor(choice, usage, meter), prompt, images);
    const report = modelReport(choice, usage, started);
    const body: JudgeResponse = { answer, provider: report.provider, model: report.model, costUsd: report.costUsd, seconds: report.seconds, calls: usage.calls };
    return NextResponse.json(body);
  } catch (error) {
    return modelErrorResponse(error, choice);
  }
}
