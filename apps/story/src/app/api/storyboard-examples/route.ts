import { NextResponse } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { listExamples } from '@/lib/server/storyboard-examples';

/** GET: the examples of *Start from an example* (ids, titles, whether they come with scenes). */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  try {
    return NextResponse.json({ examples: await listExamples() });
  } catch {
    return NextResponse.json({ error: 'The examples could not be read.' }, { status: 500 });
  }
}
