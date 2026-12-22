import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { readStoryboard, updateStoryboard } from '@/lib/server/storyboards';
import { STORYBOARD_ID, storyboardSaveSchema } from '@/lib/storyboard-doc';

type Context = { params: Promise<{ id: string }> };

const badId = () => NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
const notFound = () => NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });

/** GET: one storyboard document. */
export async function GET(_request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return badId();
  try {
    const doc = await readStoryboard(id);
    return doc ? NextResponse.json({ doc }) : notFound();
  } catch {
    return NextResponse.json({ error: 'The storyboard could not be read.' }, { status: 500 });
  }
}

/** PUT `StoryboardSave`: replaces name, settings, scenes, notes and approvals; with `knownVersionId` those of later versions stay. The current version is not here (a body with it is refused): see `/restore`. */
export async function PUT(request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return badId();
  const parsed = storyboardSaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'The storyboard is not valid.' }, { status: 400 });
  try {
    const result = await updateStoryboard(id, parsed.data);
    if (result.kind === 'missing') return notFound();
    return NextResponse.json({ doc: result.value });
  } catch {
    return NextResponse.json({ error: 'The storyboard could not be saved.' }, { status: 500 });
  }
}
