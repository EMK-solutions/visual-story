import { NextResponse, type NextRequest } from 'next/server';
import { frameMarkChangeSchema } from '@/lib/key-frame-types';
import { devOnly } from '@/lib/server/dev-only';
import { applyFrameMarkChange, readFrameMarks, writeFrameMarks } from '@/lib/server/frame-marks';

/** GET: the author's marks on key frames. */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  try {
    return NextResponse.json({ marks: await readFrameMarks() });
  } catch {
    return NextResponse.json({ error: 'frame-marks.json could not be read' }, { status: 500 });
  }
}

/** POST one change: `{ sourceKey, snapshotId, hash, verdict, note }`; `verdict: null` takes the mark away. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = frameMarkChangeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send sourceKey, snapshotId, hash, verdict and note' }, { status: 400 });
  try {
    const next = applyFrameMarkChange(await readFrameMarks(), parsed.data, new Date().toISOString());
    await writeFrameMarks(next);
    return NextResponse.json({ marks: next });
  } catch {
    return NextResponse.json({ error: 'The mark could not be saved' }, { status: 500 });
  }
}
