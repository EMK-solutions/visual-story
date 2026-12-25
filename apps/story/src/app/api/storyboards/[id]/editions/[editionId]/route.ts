import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { badEdition, editionFailure } from '@/lib/server/edition-request';
import { changeEdition } from '@/lib/server/storyboards';
import { EDITION_ID, editionChangeSchema } from '@/lib/story-editions';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';

/** PATCH `{ name }` or `{ isArchived }`: renames a variant, archives it or brings it back. Nothing is deleted. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; editionId: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id, editionId } = await params;
  if (!STORYBOARD_ID.test(id)) return NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
  if (!EDITION_ID.test(editionId)) return badEdition();
  const parsed = editionChangeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'The change is not valid.' }, { status: 400 });
  try {
    const view = await changeEdition(id, editionId, parsed.data);
    return view ? NextResponse.json(view) : NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });
  } catch (error) {
    return editionFailure(error, 'The variant could not be changed.');
  }
}
