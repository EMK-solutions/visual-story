import { NextResponse, type NextRequest } from 'next/server';
import { carriedMarks, noRoomForMarks } from '@/lib/carried-marks';
import { refusedStudio } from '@/lib/server/story-store';
import { newLookVersion } from '@/lib/server/storyboard-look';
import { versionsFullError } from '@/lib/server/storyboard-run';
import { editionFailure } from '@/lib/server/edition-request';
import { addVersion, readStoryboard, readVersion } from '@/lib/server/storyboards';
import { STORYBOARD_ID, restoreRequestSchema } from '@/lib/storyboard-doc';

const SAVE_ERROR = 'The new look could not be saved.';
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The version in the look of the settings, kept with all notes and approvals of its base; or why it cannot be. */
async function applyLook(id: string, versionId: string, now: Date): Promise<NextResponse> {
  const doc = await readStoryboard(id, { versionId });
  if (doc === null) return fail('No such storyboard.', 404);
  const full = versionsFullError(doc);
  if (full !== null) return fail(full, 409);
  const base = await readVersion(id, versionId);
  if (base === null) return fail('No such version.', 404);
  const made = newLookVersion(doc, base, now.toISOString());
  if (!made.ok) return fail(made.error, made.status);
  const noRoom = noRoomForMarks(doc, versionId, null);
  if (noRoom !== null) return fail(noRoom, 409);
  const from = { basedOn: versionId, kept: null, ...made.sides };
  const result = await addVersion(id, made.version, now, (current, newId) => carriedMarks(current, from, newId, now));
  if (result.kind === 'ok') return NextResponse.json(result.value, { status: 201 });
  if (result.kind === 'missing') return fail('No such storyboard.', 404);
  if (result.kind === 'unknown-version') return fail('No such version.', 404);
  if (result.kind === 'full') return fail('This storyboard has the most versions it can keep.', 409);
  return fail(SAVE_ERROR, 500);
}

/** POST `{ versionId }`: *Apply new look* (SS P5). The version in the colours and the font of the settings, as a new version; no model is asked. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  if (!STORYBOARD_ID.test(id)) return fail('Not a storyboard id.', 400);
  const parsed = restoreRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('The version is not valid.', 400);
  try {
    return await applyLook(id, parsed.data.versionId, new Date());
  } catch (error) {
    return editionFailure(error, SAVE_ERROR);
  }
}
