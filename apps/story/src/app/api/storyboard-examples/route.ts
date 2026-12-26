import { NextResponse } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { listExamples } from '@/lib/server/storyboard-examples';

/** GET: the examples of *Start from an example* (ids, titles, whether they come with scenes). */
export async function GET() {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  try {
    return NextResponse.json({ examples: await listExamples() });
  } catch {
    return NextResponse.json({ error: 'The examples could not be read.' }, { status: 500 });
  }
}
