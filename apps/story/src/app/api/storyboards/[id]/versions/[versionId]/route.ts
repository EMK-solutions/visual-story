import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { readVersion } from '@/lib/server/storyboards';
import { STORYBOARD_ID, VERSION_ID } from '@/lib/storyboard-doc';

/** GET: one version with its answer, project and prompt. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; versionId: string }> }) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id, versionId } = await params;
  if (!STORYBOARD_ID.test(id) || !VERSION_ID.test(versionId)) return NextResponse.json({ error: 'Not a storyboard or version id.' }, { status: 400 });
  try {
    const found = await readVersion(id, versionId);
    return found ? NextResponse.json(found) : NextResponse.json({ error: 'No such version.' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'The version could not be read.' }, { status: 500 });
  }
}
