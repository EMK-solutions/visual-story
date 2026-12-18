import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { findVersion } from '@/lib/server/gallery';
import { readVersionPrompt } from '@/lib/server/generation-input';

const query = z.object({ pattern: z.string().min(1), version: z.string().min(1) });

/** GET `?pattern=<id>&version=<id>`: the prompt the version's model read, `{ guideVersion, system, user }`; 404 when none is kept. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const params = request.nextUrl.searchParams;
  const parsed = query.safeParse({ pattern: params.get('pattern'), version: params.get('version') });
  if (!parsed.success) return NextResponse.json({ error: 'Give ?pattern= and ?version=' }, { status: 400 });
  try {
    const found = await findVersion(parsed.data.pattern, parsed.data.version);
    if (!found) return NextResponse.json({ error: 'No such pattern or version' }, { status: 404 });
    const prompt = await readVersionPrompt(found.entry.dir, found.version);
    if (!prompt) return NextResponse.json({ error: 'No prompt is kept for this version' }, { status: 404 });
    return NextResponse.json(prompt);
  } catch {
    return NextResponse.json({ error: 'The prompt could not be read.' }, { status: 500 });
  }
}
