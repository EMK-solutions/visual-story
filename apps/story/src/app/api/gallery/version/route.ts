import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { compileVersion, findVersion, versionCounts, wordsOf } from '@/lib/server/gallery';
import { latestJudgement } from '@/lib/server/judge-notes';
import type { GalleryVersionAnswer } from '@/lib/gallery-types';

const query = z.object({ pattern: z.string().min(1), version: z.string().min(1) });

/** GET `?pattern=<id>&version=<id>`: the compiled project and its counts; 422 `{ error, issues }` when it does not compile. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const params = request.nextUrl.searchParams;
  const parsed = query.safeParse({ pattern: params.get('pattern'), version: params.get('version') });
  if (!parsed.success) return NextResponse.json({ error: 'Give ?pattern= and ?version=' }, { status: 400 });
  try {
    const found = await findVersion(parsed.data.pattern, parsed.data.version);
    if (!found) return NextResponse.json({ error: 'No such pattern or version' }, { status: 404 });
    const compiled = await compileVersion(found.entry, found.version);
    if (!compiled.ok) return NextResponse.json({ error: 'This version does not compile', issues: compiled.issues }, { status: 422 });
    const answer: GalleryVersionAnswer = { project: compiled.project, counts: versionCounts(compiled.project, await wordsOf(found.entry)) };
    const judgement = await latestJudgement(parsed.data.pattern, parsed.data.version);
    if (judgement) answer.judgement = judgement;
    return NextResponse.json(answer);
  } catch {
    return NextResponse.json({ error: 'The version could not be read. Another program may be using its files: close it and try again.' }, { status: 500 });
  }
}
