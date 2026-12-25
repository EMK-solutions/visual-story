import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { refusedStudio } from '@/lib/server/story-store';
import { createStoryboard, listStoryboards } from '@/lib/server/storyboards';
import { DEFAULT_STORYBOARD_NAME, STORYBOARD_NAME_LIMIT } from '@/lib/storyboard-doc';

const createBody = z.strictObject({ name: z.string().trim().min(1).max(STORYBOARD_NAME_LIMIT).optional() });

/** A body that is empty counts as `{}`; one that is not JSON is `null`, which the schema refuses. */
function parseBody(text: string): unknown {
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** GET: the storyboards, newest first. */
export async function GET() {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  try {
    return NextResponse.json({ storyboards: await listStoryboards() });
  } catch {
    return NextResponse.json({ error: 'The storyboards could not be read.' }, { status: 500 });
  }
}

/** POST `{ name? }`: a new, empty storyboard with the default settings. */
export async function POST(request: NextRequest) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const parsed = createBody.safeParse(parseBody(await request.text().catch(() => '')));
  if (!parsed.success) return NextResponse.json({ error: 'The name must be 1 to 120 characters.' }, { status: 400 });
  try {
    return NextResponse.json({ doc: await createStoryboard(parsed.data.name ?? DEFAULT_STORYBOARD_NAME) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'The storyboard could not be saved.' }, { status: 500 });
  }
}
