import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { restoreVersion } from '@/lib/server/storyboards';
import { STORYBOARD_ID, restoreRequestSchema } from '@/lib/storyboard-doc';

/** POST `{ versionId }`: makes an earlier version the current one (*Restore*). The only way besides adding a version. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return NextResponse.json({ error: 'Not a storyboard id.' }, { status: 400 });
  const parsed = restoreRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'The version is not valid.' }, { status: 400 });
  try {
    const result = await restoreVersion(id, parsed.data.versionId);
    if (result.kind === 'missing') return NextResponse.json({ error: 'No such storyboard.' }, { status: 404 });
    if (result.kind === 'unknown-version') return NextResponse.json({ error: 'No such version.' }, { status: 404 });
    return NextResponse.json({ doc: result.value });
  } catch {
    return NextResponse.json({ error: 'The version could not be restored.' }, { status: 500 });
  }
}
