import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { sourceProject } from '@/lib/server/key-frames';

/** GET `?source=<key>`: the project of one source, to draw its frames. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const key = request.nextUrl.searchParams.get('source') ?? '';
  try {
    const project = await sourceProject(key);
    return project ? NextResponse.json({ project }) : NextResponse.json({ error: 'No such source' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'The story could not be built' }, { status: 500 });
  }
}
