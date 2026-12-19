import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { estimateStoryboard } from '@/lib/server/storyboard-estimate';
import { readStoryboard } from '@/lib/server/storyboards';
import { STORYBOARD_ID, type StoryboardDoc } from '@/lib/storyboard-doc';

type Context = { params: Promise<{ id: string }> };

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * GET: what each create action would about cost and take, and why none can run now (no words, too long, a provider
 * without a key). Reads the storyboard; calls no model.
 */
export async function GET(_request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return fail('Not a storyboard id.', 400);
  let doc: StoryboardDoc | null;
  try {
    doc = await readStoryboard(id);
  } catch {
    return fail('The storyboard could not be read.', 500);
  }
  if (doc === null) return fail('No such storyboard.', 404);
  try {
    return NextResponse.json(await estimateStoryboard(doc));
  } catch {
    return fail('The guide could not be loaded.', 500);
  }
}
