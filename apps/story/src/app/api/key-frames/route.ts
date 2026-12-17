import { NextResponse } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { listKeyFrames } from '@/lib/server/key-frames';

/** GET: every source and its key frames, with their labels. */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  return NextResponse.json(await listKeyFrames());
}
