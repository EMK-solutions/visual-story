import { NextResponse } from 'next/server';
import { bestUseCaseVersions } from '@/lib/server/best-versions';
import { v2Ids } from '@/lib/server/use-cases-v2';

/** GET: the demo ids that have a mixed-mode v2, and the version of each use case the author marked best (none when `marks.json` cannot be read). */
export async function GET() {
  const best = await bestUseCaseVersions().catch(() => ({}));
  return NextResponse.json({ ids: await v2Ids(), best });
}
