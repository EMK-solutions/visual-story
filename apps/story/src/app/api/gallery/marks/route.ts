import { NextResponse, type NextRequest } from 'next/server';
import { markChangeSchema } from '@/lib/gallery-types';
import { devOnly } from '@/lib/server/dev-only';
import { findPatterns } from '@/lib/server/gallery';
import { applyMarkChange, readMarks, writeMarks } from '@/lib/server/gallery-marks';

/** POST a mark change (set or clear a verdict, or the best version of a pattern): answers the whole marks file. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = markChangeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Not a valid mark change' }, { status: 400 });
  const change = parsed.data;
  const versionId = 'best' in change ? change.best : change.versionId;
  try {
    const { entries } = await findPatterns();
    const pattern = entries.find((entry) => entry.pattern.id === change.patternId)?.pattern;
    if (!pattern || (versionId !== null && !pattern.versions.some((version) => version.id === versionId))) {
      return NextResponse.json({ error: 'No such pattern or version' }, { status: 404 });
    }
    const marks = applyMarkChange(await readMarks(), change, new Date().toISOString());
    await writeMarks(marks);
    return NextResponse.json({ marks });
  } catch {
    return NextResponse.json({ error: 'The marks could not be saved. Another program may be using the file: close it and try again.' }, { status: 500 });
  }
}
