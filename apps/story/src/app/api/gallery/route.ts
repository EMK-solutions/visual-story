import { NextResponse } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { listPatterns } from '@/lib/server/gallery';
import { readMarks } from '@/lib/server/gallery-marks';
import type { GalleryList } from '@/lib/gallery-types';

/** GET: every pattern of the gallery with its versions (and whether each compiles), and the marks. `problems` names a `pattern.json` that could not be read. */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  try {
    const [{ patterns, problems }, marks] = await Promise.all([listPatterns(), readMarks()]);
    const answer: GalleryList & { problems: string[] } = { patterns, marks, problems };
    return NextResponse.json(answer);
  } catch {
    return NextResponse.json({ error: 'The gallery could not be read. Another program may be using its files: close it and try again.' }, { status: 500 });
  }
}
