import { validateProject } from '@visual-flow/story-core';
import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { badEdition, editionFailure, editionParam } from '@/lib/server/edition-request';
import { addVersion, deleteVersions } from '@/lib/server/storyboards';
import { STORYBOARD_ID, VERSION_ID, newVersionSchema } from '@/lib/storyboard-doc';

/** POST `NewVersion` (`?edition=`, needed when there are several variants and it is based on none): keeps a version's answer, project and prompt, and makes it the current one. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
  const editionId = editionParam(request);
  if (editionId === null) return badEdition();
  const parsed = newVersionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'The version is not valid.' }, { status: 400 });
  let toStore = parsed.data;
  if (parsed.data.project !== null) {
    const checked = validateProject(parsed.data.project);
    if (!checked.ok) return NextResponse.json({ error: `The project is not a valid story: ${checked.issues[0] ?? 'unknown fault'}` }, { status: 400 });
    toStore = { ...parsed.data, project: checked.project };
  }
  try {
    const result = await addVersion(id, toStore, new Date(), undefined, editionId);
    if (result.kind === 'missing') return NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });
    if (result.kind === 'unknown-version') return NextResponse.json({ error: 'The version it is based on does not exist.' }, { status: 400 });
    if (result.kind === 'invalid-project') return NextResponse.json({ error: `The project is not a valid story: ${result.issue}` }, { status: 400 });
    if (result.kind === 'full') return NextResponse.json({ error: 'This storyboard has the most versions it can keep.' }, { status: 409 });
    return NextResponse.json(result.value, { status: 201 });
  } catch (error) {
    return editionFailure(error, 'The version could not be saved.');
  }
}

/** DELETE `?newest=<v>` (`?edition=`, needed when there are several variants): deletes every version of the variant with its files, notes and approvals. `newest`: the newest version the page knows; 409 when there is another by now. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
  const editionId = editionParam(request);
  if (editionId === null) return badEdition();
  const newestId = request.nextUrl.searchParams.get('newest') ?? '';
  if (!VERSION_ID.test(newestId)) return NextResponse.json({ error: 'Not a version id.' }, { status: 400 });
  try {
    const result = await deleteVersions(id, newestId, new Date(), editionId);
    if (result.kind === 'missing') return NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });
    return NextResponse.json({ doc: result.value });
  } catch (error) {
    return editionFailure(error, 'The versions could not be deleted.');
  }
}
