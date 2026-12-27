import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { readStoredVersion } from '@/lib/server/storyboards';
import { STORYBOARD_ID, VERSION_ID } from '@/lib/storyboard-doc';

/** GET: one version with its answer, project and prompt as they were made, and `textSteps`: what the author changed by hand on its texts. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; versionId: string }> }) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id, versionId } = await params;
  if (!STORYBOARD_ID.test(id) || !VERSION_ID.test(versionId)) return NextResponse.json({ error: 'Not a storyboard or version id.' }, { status: 400 });
  try {
    const found = await readStoredVersion(id, versionId);
    return found ? NextResponse.json(found) : NextResponse.json({ error: 'No such version.' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'The version could not be read.' }, { status: 500 });
  }
}
