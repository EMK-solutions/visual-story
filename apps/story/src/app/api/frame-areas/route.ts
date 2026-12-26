import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { FRAME_AREA_IDS } from '@/components/frame-area-demos';
import { SPEAKER_IDS } from '@/components/speaker-demos';
import { readFrameAreaAnswer } from '@/lib/server/frame-areas';

/** Only the stories written by hand, the reference set and the speaker stories: no path ever comes from the request. */
const query = z.object({ id: z.enum([...FRAME_AREA_IDS, ...SPEAKER_IDS]) });

/** GET `?id=<fa-id or speaker id>`: `{ answer }`, the hand-written v3 answer of a story; 404 `{ error }` for another id; 500 `{ error }` when it cannot be read. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const parsed = query.safeParse({ id: request.nextUrl.searchParams.get('id') });
  if (!parsed.success) return NextResponse.json({ error: 'No such frame-area story' }, { status: 404 });
  try {
    const answer = await readFrameAreaAnswer(parsed.data.id);
    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json({ error: 'The answer could not be read.' }, { status: 500 });
  }
}
