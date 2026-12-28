import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { editionFailure } from '@/lib/server/edition-request';
import { editionStates } from '@/lib/server/edition-states';
import { createEdition } from '@/lib/server/storyboards';
import { newEditionSchema } from '@/lib/story-editions';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';

/** GET: every variant with how many of its scenes are out of date. Reads their projects; no model call. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
  try {
    const editions = await editionStates(id);
    return editions ? NextResponse.json({ editions }) : NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });
  } catch (error) {
    return editionFailure(error, 'The variants could not be read.');
  }
}

/** POST `{ name, from, shape, start }`: a new variant of the story (SV, ADR-016) with the settings of `from`; `start: 'adapt'` has its runs adapt the key frames of `from` (ADR-025), `'copy'` brings them along, in the same shape. No model is asked. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
  const parsed = newEditionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'The variant is not valid.' }, { status: 400 });
  try {
    const view = await createEdition(id, parsed.data);
    return view ? NextResponse.json(view, { status: 201 }) : NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });
  } catch (error) {
    return editionFailure(error, 'The variant could not be made.');
  }
}
