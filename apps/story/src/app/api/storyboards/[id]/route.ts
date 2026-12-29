import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { badEdition, editionFailure, editionParam } from '@/lib/server/edition-request';
import { SaveConflict } from '@/lib/server/save-conflict';
import { openEdition, storyboardTime, updateStoryboard } from '@/lib/server/storyboards';
import { STORYBOARD_ID, storyboardSaveSchema } from '@/lib/storyboard-doc';

type Context = { params: Promise<{ id: string }> };

const badId = () => NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
const notFound = () => NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });

/** GET: one variant of a storyboard as a document (`?edition=`; without it the first that is not archived), its id, and all variants. With `since=<updatedAt>`: `{ unchanged: true }` when the storyboard still has that time. */
export async function GET(request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return badId();
  const editionId = editionParam(request);
  if (editionId === null) return badEdition();
  const since = request.nextUrl.searchParams.get('since');
  try {
    // A page asks every few seconds: the time alone answers most of these. When it cannot be read, the document says why.
    if (since !== null && (await storyboardTime(id).catch(() => null)) === since) return NextResponse.json({ unchanged: true });
    const view = await openEdition(id, editionId);
    if (view === null) return notFound();
    return NextResponse.json(view.doc.updatedAt === since ? { unchanged: true } : view);
  } catch (error) {
    return editionFailure(error, 'The storyboard could not be read.');
  }
}

/**
 * PUT `StoryboardSave` (`?edition=`, needed when there are several variants): replaces name, settings, scenes, notes and approvals; with `knownVersionId` those of later versions stay. The current version is not here (a body with it is refused): see `/restore`.
 * With `base` only the parts it names are changed; 409 `{ error, parts }`, and nothing is saved, when one of them was changed by somebody else too.
 */
export async function PUT(request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return badId();
  const editionId = editionParam(request);
  if (editionId === null) return badEdition();
  const parsed = storyboardSaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'The storyboard is not valid.' }, { status: 400 });
  try {
    const result = await updateStoryboard(id, parsed.data, new Date(), editionId);
    if (result.kind === 'missing') return notFound();
    return NextResponse.json({ doc: result.value });
  } catch (error) {
    if (error instanceof SaveConflict) return NextResponse.json({ error: 'The storyboard was changed outside this page.', parts: error.parts }, { status: 409 });
    return editionFailure(error, 'The storyboard could not be saved.');
  }
}
