import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { sceneIdsField } from '@/lib/server/agent-fields';
import { devOnly } from '@/lib/server/dev-only';
import { estimateScenes, estimateStoryboard } from '@/lib/server/storyboard-estimate';
import { readStoryboard, readVersion } from '@/lib/server/storyboards';
import { STORYBOARD_ID, VERSION_ID, type StoryboardDoc } from '@/lib/storyboard-doc';

type Context = { params: Promise<{ id: string }> };

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

const query = z.object({ scenes: sceneIdsField, base: z.string().regex(VERSION_ID).optional() });

/** What the parameters ask for: chosen scenes on a base, everything (null), or a fault (undefined). */
function askedOf(params: URLSearchParams): z.infer<typeof query> | null | undefined {
  const scenes = params.get('scenes');
  const base = params.get('base');
  if (scenes === null && base === null) return null;
  return query.safeParse({ scenes: scenes?.split(','), base: base ?? undefined }).data;
}

/**
 * GET: what each create action would about cost and take, and why none can run now (no words, too long, a provider
 * without a key). With `?scenes=<ids, by comma>&base=<version>`: key frames for these scenes, the others of `base` kept
 * (left out: a first run). Reads the storyboard; calls no model.
 */
export async function GET(request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return fail('Not a storyboard id.', 400);
  const asked = askedOf(request.nextUrl.searchParams);
  if (asked === undefined) return fail('Not a list of scenes and a version.', 400);
  let doc: StoryboardDoc | null;
  let base: Awaited<ReturnType<typeof readVersion>> = null;
  try {
    doc = await readStoryboard(id);
    if (doc !== null && asked?.base !== undefined) base = await readVersion(id, asked.base);
  } catch {
    return fail('The storyboard could not be read.', 500);
  }
  if (doc === null) return fail('No such storyboard.', 404);
  if (asked?.base !== undefined && base === null) return fail('No such version.', 404);
  try {
    return NextResponse.json(await (asked === null ? estimateStoryboard(doc) : estimateScenes(doc, asked.scenes, base)));
  } catch {
    return fail('The guide could not be loaded.', 500);
  }
}
