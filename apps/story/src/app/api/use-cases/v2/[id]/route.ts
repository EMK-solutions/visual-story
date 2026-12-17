import { NextResponse, type NextRequest } from 'next/server';
import { readV2, readV2Answer } from '@/lib/server/use-cases-v2';

/** GET: the v2 project of one use case, and the model's answer it was made from (null when not kept). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await readV2(id);
  return project ? NextResponse.json({ project, answer: await readV2Answer(id) }) : NextResponse.json({ error: 'No v2 for this use case' }, { status: 404 });
}
