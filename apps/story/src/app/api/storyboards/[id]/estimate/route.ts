import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { adaptSourceOf, type AdaptSource } from '@/lib/server/adapted-story';
import { sceneIdsField } from '@/lib/server/agent-fields';
import { refusedStudio } from '@/lib/server/story-store';
import { estimateScenes, estimateStoryboard } from '@/lib/server/storyboard-estimate';
import { badEdition, editionFailure, editionParam } from '@/lib/server/edition-request';
import { readAllVersions, readEdition, readVersion } from '@/lib/server/storyboards';
import { STORYBOARD_ID, VERSION_ID, type StoryboardDoc, type StoryboardVersion } from '@/lib/storyboard-doc';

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
 * (left out: a first run). `edition=<id>`: the variant, needed when there are several and no base says it. Reads the storyboard; calls no model.
 */
export async function GET(request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return fail('Not a storyboard id.', 400);
  const editionId = editionParam(request);
  if (editionId === null) return badEdition();
  const asked = askedOf(request.nextUrl.searchParams);
  if (asked === undefined) return fail('Not a list of scenes and a version.', 400);
  let doc: StoryboardDoc | null;
  let history: StoryboardVersion[];
  let source: AdaptSource | null = null;
  let base: Awaited<ReturnType<typeof readVersion>> = null;
  try {
    const view = await readEdition(id, { editionId, versionId: asked?.base });
    doc = view?.doc ?? null;
    source = view === null ? null : await adaptSourceOf(view);
    history = await readAllVersions(id);
    // Only a version of this variant: a run refuses another one too.
    if (asked?.base !== undefined && doc?.versions.some((version) => version.id === asked.base)) base = await readVersion(id, asked.base);
  } catch (error) {
    return editionFailure(error, 'The storyboard could not be read.');
  }
  if (doc === null) return fail('No such storyboard.', 404);
  if (asked?.base !== undefined && base === null) return fail('No such version.', 404);
  try {
    return NextResponse.json(await (asked === null ? estimateStoryboard(doc, process.env, history, source) : estimateScenes(doc, asked.scenes, base, process.env, history, source)));
  } catch {
    return fail('The guide could not be loaded.', 500);
  }
}
